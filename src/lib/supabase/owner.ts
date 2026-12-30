import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import type { Db } from "./server";

/**
 * Contexto sin cookies: el servidor MCP (Claude) y el cron de avisos no traen sesión.
 * Inician sesión como un usuario y ejecutan dentro de este contexto, así requireUser()
 * y todas las consultas y acciones existentes funcionan igual, con RLS incluido.
 * - MCP: el dueño con MCP_SECRET (ROOT_EMAIL / ROOT_PASSWORD); cualquier otro usuario con su
 *   propio secreto (settings.mcp_secret), entrando como él con SUPABASE_SECRET_KEY.
 * - Cron: cada usuario de la app, uno detrás de otro (necesita SUPABASE_SECRET_KEY);
 *   sin esa clave, solo el dueño.
 */
type UserSession = { supabase: Db; userId: string; email: string };

// Guarda cómo obtener la sesión, no la sesión: solo se inicia sesión si algo la necesita
// (así el MCP puede presentarse y listar herramientas aunque falten credenciales).
const store = new AsyncLocalStorage<() => Promise<UserSession>>();
const cached = new Map<string, { ctx: UserSession; expiresAt: number }>();

export const ownerContext = () => store.getStore();

const anonClient = () => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const adminClient = () => {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY en .env");
  return createClient(SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });
};

const pending = new Map<string, Promise<UserSession>>();

/**
 * Sesión guardada mientras le quede más de un minuto. Las peticiones a la vez comparten el mismo
 * inicio de sesión: React cache() no memoriza en rutas API, y una herramienta que lanza varias
 * consultas en paralelo pediría varios enlaces mágicos, y cada uno invalida el anterior.
 */
async function remember(key: string, signIn: () => Promise<{ ctx: UserSession; expiresAt: number }>) {
  const hit = cached.get(key);
  if (hit && hit.expiresAt > Date.now() + 60_000) return hit.ctx;
  let inFlight = pending.get(key);
  if (!inFlight) {
    inFlight = signIn()
      .then((fresh) => {
        cached.set(key, fresh);
        return fresh.ctx;
      })
      .finally(() => pending.delete(key));
    pending.set(key, inFlight);
  }
  return inFlight;
}

function signInOwner() {
  return remember("owner", async () => {
    const email = process.env.ROOT_EMAIL;
    const password = process.env.ROOT_PASSWORD;
    if (!email || !password) throw new Error("Faltan ROOT_EMAIL y ROOT_PASSWORD en .env");
    const supabase = anonClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) throw new Error(`No se pudo iniciar sesión como propietario: ${error?.message ?? "sin sesión"}`);
    return { ctx: { supabase: supabase as unknown as Db, userId: data.user.id, email }, expiresAt: (data.session.expires_at ?? 0) * 1000 };
  });
}

/**
 * Sesión de cualquier usuario sin su contraseña: la clave secreta genera un enlace mágico
 * (no se envía ningún correo) y se canjea al momento. Solo lo usa el cron.
 */
function signInAs(email: string) {
  return remember(email, async () => {
    const { data: link, error } = await adminClient().auth.admin.generateLink({ type: "magiclink", email });
    if (error || !link.properties?.hashed_token) throw new Error(`No se pudo entrar como ${email}: ${error?.message ?? "sin enlace"}`);
    const supabase = anonClient();
    const { data, error: otpError } = await supabase.auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
    if (otpError || !data.session || !data.user) throw new Error(`No se pudo entrar como ${email}: ${otpError?.message ?? "sin sesión"}`);
    return { ctx: { supabase: supabase as unknown as Db, userId: data.user.id, email }, expiresAt: (data.session.expires_at ?? 0) * 1000 };
  });
}

export function runAsOwner<T>(fn: () => Promise<T>): Promise<T> {
  return store.run(signInOwner, fn);
}

export function runAsUser<T>(email: string, fn: () => Promise<T>): Promise<T> {
  return store.run(() => signInAs(email), fn);
}

/** Emails de todos los usuarios de la app (con SUPABASE_SECRET_KEY), o solo el del dueño. */
export async function appUserEmails(): Promise<string[]> {
  if (!process.env.SUPABASE_SECRET_KEY) return process.env.ROOT_EMAIL ? [process.env.ROOT_EMAIL] : [];
  const { data, error } = await adminClient().auth.admin.listUsers({ perPage: 100 });
  if (error) throw new Error(error.message);
  return data.users.map((u) => u.email).filter((e): e is string => Boolean(e));
}

/**
 * Quién tiene posts de esa red programados cuya hora ha llegado (specs 023 y 026), para no iniciar sesión cada 5 minutos como
 * todos. Sin SUPABASE_SECRET_KEY no se puede mirar: solo el dueño (null = su sesión).
 */
export async function emailsWithDuePosts(table: "linkedin_posts" | "instagram_posts", now: string): Promise<Array<string | null>> {
  if (!process.env.SUPABASE_SECRET_KEY) return [null];
  const admin = adminClient();
  const { data, error } = await admin.from(table).select("user_id").is("published_at", null).lte("scheduled_at", now);
  if (error) throw new Error(error.message);
  const ids = [...new Set((data ?? []).map((row) => row.user_id as string))];
  const users = await Promise.all(ids.map((id) => admin.auth.admin.getUserById(id)));
  return users.flatMap(({ data: found }) => (found.user?.email ? [found.user.email] : []));
}

/** Email del usuario cuyo conector de Claude usa este secreto (settings.mcp_secret), o null. */
export async function emailForMcpSecret(secret: string) {
  if (!process.env.SUPABASE_SECRET_KEY || !/^[a-f0-9]{48}$/.test(secret)) return null;
  const admin = adminClient();
  const { data } = await admin.from("settings").select("user_id").eq("mcp_secret", secret).maybeSingle();
  if (!data?.user_id) return null;
  const { data: user } = await admin.auth.admin.getUserById(data.user_id);
  return user.user?.email ?? null;
}

/** ¿Es el dueño de la app? (Su conector usa MCP_SECRET y ROOT_EMAIL.) */
export const isOwnerEmail = (email: string | null | undefined) =>
  Boolean(email && process.env.ROOT_EMAIL && email.toLowerCase() === process.env.ROOT_EMAIL.toLowerCase());

/** Compara secretos sin filtrar información por el tiempo de respuesta. */
export function sameSecret(given: string | null | undefined, expected: string | undefined) {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
