// Entorno de los tests. Solo se lee `.env.test`: nunca `.env`, que tiene las claves de producción.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type TestEnv = Record<string, string>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
/**
 * Claves que deben ir vacías en test: el push no se manda nunca de verdad y Google Places (spec 018, de pago) tampoco se llama:
 * los tests simulan `fetch` con una clave falsa que ponen ellos mismos dentro del test. LinkedIn (spec 023) e Instagram (026), igual:
 * ningún test puede publicar de verdad.
 */
const MUST_BE_EMPTY = ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "GOOGLE_PLACES_API_KEY", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET", "INSTAGRAM_CONFIG_ID"];

/** Parser mínimo de archivos .env: `CLAVE=valor`, comentarios con # y comillas opcionales. */
export function parseEnv(text: string): TestEnv {
  const env: TestEnv = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    env[key] = value;
  }
  return env;
}

/** Claves que declara `.env.example`: todas se pasan de forma explícita al servidor de e2e. */
export function exampleKeys(dir = process.cwd()) {
  const file = join(dir, ".env.example");
  return existsSync(file) ? Object.keys(parseEnv(readFileSync(file, "utf8"))) : [];
}

/**
 * Lee `.env.test` y devuelve todas las claves de `.env.example` (vacías si no están).
 * Así nada se hereda de `.env`: Next no pisa las variables que ya existen en process.env.
 */
export function loadTestEnv(dir = process.cwd()): TestEnv {
  const file = join(dir, ".env.test");
  if (!existsSync(file)) throw new Error("Falta .env.test: ejecuta npm run test:env");
  const values = parseEnv(readFileSync(file, "utf8"));
  const keys = new Set([...exampleKeys(dir), ...Object.keys(values)]);
  return Object.fromEntries([...keys].map((key) => [key, values[key] ?? ""]));
}

/** La guardia: se niega a seguir si Supabase no es local o si el push tiene clave. */
export function assertLocalTestEnv(env: TestEnv) {
  const raw = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  let host = "";
  try {
    host = new URL(raw).hostname;
  } catch {
    // URL vacía o mal formada: tampoco es local.
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`«${raw}» no es un Supabase local: los tests solo corren contra localhost o 127.0.0.1`);
  }
  const withKey = MUST_BE_EMPTY.filter((key) => env[key]);
  if (withKey.length) throw new Error(`El push debe ir sin clave en test (${withKey.join(", ")})`);
}

/** Entorno completo del servidor de e2e y de los tests de integración, ya comprobado. */
export function testServerEnv(dir = process.cwd()): TestEnv {
  const env = loadTestEnv(dir);
  assertLocalTestEnv(env);
  return env;
}

/** Copia el entorno de test a process.env (antes de importar nada de la app). */
export function applyTestEnv(dir = process.cwd()) {
  const env = testServerEnv(dir);
  Object.assign(process.env, env);
  return env;
}

/** Comprueba que el Supabase local responde; falla rápido con un mensaje claro. */
export async function assertSupabaseUp(env: TestEnv, timeoutMs = 5000) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    throw new Error(`Supabase local no responde en ${url}: arráncalo con npm run db:start`);
  }
}

/** Lo que hacen los globalSetup de integración y de e2e antes de ejecutar ningún test. */
export async function prepareTestRun(dir = process.cwd()) {
  const env = testServerEnv(dir);
  await assertSupabaseUp(env);
  return env;
}
