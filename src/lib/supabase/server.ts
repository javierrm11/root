import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { ownerContext } from "./owner";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el proxy ya refresca la sesión.
        }
      },
    },
  });
}

export type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Data Access Layer: devuelve el cliente y el id del usuario o redirige a /login.
 * Lee cookies, así que solo puede usarse dentro de <Suspense> o en Server Actions.
 *
 * `io()` saca de cualquier prerender (build o prefetch) todo lo que viene después:
 * getClaims() compara la caducidad del token con Date.now(), y las consultas usan "hoy".
 * En peticiones reales y Server Actions se resuelve al instante.
 */
export const requireUser = cache(async (): Promise<{ supabase: Db; userId: string; email: string | null }> => {
  const session = ownerContext(); // MCP o cron: sesión sin cookies (ver owner.ts)
  if (session) return session();
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId, email: (data?.claims?.email as string | undefined) ?? null };
});

export type UserCtx = Awaited<ReturnType<typeof requireUser>>;

/** Desenvuelve una respuesta de Supabase o lanza el error (lo recoge error.tsx). */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
