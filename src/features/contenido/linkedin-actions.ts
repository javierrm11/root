"use server";

import { mutate, type ActionResult } from "@/lib/actions";
import { removePaths } from "@/lib/storage";

// Lo que el usuario hace con un post de LinkedIn en la app (spec 015). Claude no puede borrar ni marcar como publicado.

/** Marca el post como publicado (ahora) o lo vuelve a pendiente. */
export async function setPostPublished(id: string, done: boolean): Promise<ActionResult> {
  return mutate(({ supabase }) =>
    supabase.from("linkedin_posts").update({ published_at: done ? new Date().toISOString() : null }).eq("id", id),
  );
}

/** Borra el post y su imagen (RLS: de una id ajena no encuentra ni borra nada). */
export async function deleteLinkedinPost(id: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    // Primero la fila y después el archivo: si falla el borrado de la fila, la imagen sigue donde apunta.
    const { data: post } = await supabase.from("linkedin_posts").select("image_path").eq("id", id).maybeSingle();
    const { error } = await supabase.from("linkedin_posts").delete().eq("id", id);
    if (error) return { error };
    await removePaths(supabase, [post?.image_path]);
  });
}
