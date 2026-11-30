// Siembra datos con el cliente de un usuario (con su sesión, así que RLS aplica igual que en la app).
// Lo reutilizan los e2e de las specs 003 y 001.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { TEST_ENV } from "./users";

type Credentials = { email: string; password: string };

export async function clientFor(user: Credentials): Promise<SupabaseClient> {
  const db = createClient(TEST_ENV.NEXT_PUBLIC_SUPABASE_URL, TEST_ENV.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.auth.signInWithPassword(user);
  if (error) throw new Error(`No se pudo iniciar sesión como ${user.email}: ${error.message}`);
  return db;
}

/** Nombre único para no chocar con otros tests ni con ejecuciones anteriores. */
export const unique = (prefix: string) => `${prefix} ${randomUUID().slice(0, 8)}`;

/** Inserta una fila como ese usuario y devuelve la fila creada. */
export async function seed<T extends Record<string, unknown>>(user: Credentials, table: string, fields: T) {
  const db = await clientFor(user);
  const { data, error } = await db.from(table).insert(fields).select().single();
  if (error) throw new Error(`No se pudo sembrar ${table}: ${error.message}`);
  return data as T & { id: string };
}

/** Borra filas sembradas (por id) como ese usuario. */
export async function unseed(user: Credentials, table: string, ids: string[]) {
  const db = await clientFor(user);
  await db.from(table).delete().in("id", ids);
}
