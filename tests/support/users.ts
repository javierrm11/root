// Usuarios de prueba desechables (uno o dos por archivo). Al borrarlos, el `on delete cascade`
// de user_id se lleva todas sus filas; sus archivos de Storage se borran aquí.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { FILES_BUCKET } from "@/lib/env";

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const adminClient = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, opts);
export const anonClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

export type TestUser = { id: string; email: string; password: string; db: SupabaseClient };

/** Crea un usuario con email único y devuelve un cliente con su sesión. */
export async function createTestUser(prefix = "u"): Promise<TestUser> {
  const email = `${prefix}-${randomUUID().slice(0, 8)}@root.test`;
  const password = `pw-${randomUUID()}`;
  const { data, error } = await adminClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`No se pudo crear ${email}: ${error?.message}`);
  return { id: data.user.id, email, password, db: await signedIn(email, password) };
}

export async function signedIn(email: string, password: string) {
  const db = anonClient();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`No se pudo iniciar sesión como ${email}: ${error.message}`);
  return db;
}

/** Borra los archivos de su carpeta y el usuario (y, en cascada, sus filas). */
export async function deleteTestUser(user: TestUser | undefined) {
  if (!user) return;
  const admin = adminClient();
  await removeFolder(admin, user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new Error(`No se pudo borrar ${user.email}: ${error.message}`);
}

async function removeFolder(admin: SupabaseClient, prefix: string): Promise<void> {
  const { data } = await admin.storage.from(FILES_BUCKET).list(prefix, { limit: 1000 });
  for (const entry of data ?? []) {
    const path = `${prefix}/${entry.name}`;
    if (entry.id) await admin.storage.from(FILES_BUCKET).remove([path]);
    else await removeFolder(admin, path);
  }
}

/** Pone «No molestar de noche» a false: si no, los tests de push fallan de 23:00 a 8:00. */
export async function quietOff(user: TestUser, notifications: Record<string, boolean> = {}) {
  const { error } = await adminClient()
    .from("settings")
    .upsert(
      {
        user_id: user.id,
        notifications: { estudio: true, contenido: true, facturas: true, domingo: true, gym: false, silencio: false, ...notifications },
      },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(error.message);
}
