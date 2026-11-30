// Usuarios desechables de los flujos (D-014): uno por test, creado con la clave secreta del
// Supabase local. Al borrarlo, la cascada de user_id se lleva sus filas; su Storage se vacía aquí.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertLocalTestEnv } from "../../support/env";
import { removeFolder } from "../../support/storage";
import { clientFor } from "./seed";
import { TEST_ENV } from "./users";

export const BUCKET = "files";
const E2E_EMAIL = /^e2e-[0-9a-f]{8}@root\.test$/;

export function admin(): SupabaseClient {
  assertLocalTestEnv(TEST_ENV);
  return createClient(TEST_ENV.NEXT_PUBLIC_SUPABASE_URL, TEST_ENV.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type E2EUser = { id: string; email: string; password: string; db: SupabaseClient };

export async function createE2EUser(): Promise<E2EUser> {
  const email = `e2e-${randomUUID().slice(0, 8)}@root.test`;
  const password = `pw-${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`No se pudo crear ${email}: ${error?.message}`);
  return { id: data.user.id, email, password, db: await clientFor({ email, password }) };
}

export async function deleteE2EUser(id: string) {
  const client = admin();
  await removeFolder(client, BUCKET, id);
  const { error } = await client.auth.admin.deleteUser(id);
  if (error) throw new Error(`No se pudo borrar el usuario ${id}: ${error.message}`);
}

/** Usuarios e2e que quedaron de una ejecución cortada hace más de una hora. */
export async function removeOrphans(maxAgeMs = 3_600_000) {
  const { data, error } = await admin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(error.message);
  const old = data.users.filter((u) => E2E_EMAIL.test(u.email ?? "") && Date.now() - Date.parse(u.created_at) > maxAgeMs);
  for (const user of old) await deleteE2EUser(user.id);
}
