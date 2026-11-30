// Limpieza de Storage para los usuarios de prueba (integración y e2e).
import type { SupabaseClient } from "@supabase/supabase-js";

/** Borra todo lo que cuelga de una carpeta del bucket (con la clave secreta). */
export async function removeFolder(admin: SupabaseClient, bucket: string, prefix: string): Promise<void> {
  const { data } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  for (const entry of data ?? []) {
    const path = `${prefix}/${entry.name}`;
    if (entry.id) await admin.storage.from(bucket).remove([path]);
    else await removeFolder(admin, bucket, path);
  }
}
