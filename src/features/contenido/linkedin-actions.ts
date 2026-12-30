"use server";

import { mutate, type ActionResult } from "@/lib/actions";
import { removePaths } from "@/lib/storage";
import { linkedin } from "./linkedin-publish";

// Lo que el usuario hace con un post de LinkedIn en la app (specs 015 y 023); la lógica es la de social-publish.ts.
// Claude no puede borrar, marcar como publicado, programar ni publicar.

export async function setPostPublished(id: string, done: boolean): Promise<ActionResult> {
  return linkedin.setPublished(id, done);
}

export async function schedulePost(id: string): Promise<ActionResult> {
  return linkedin.schedule(id);
}

export async function schedulePosts(ids: string[]): Promise<ActionResult> {
  return linkedin.scheduleMany(ids);
}

export async function unschedulePost(id: string): Promise<ActionResult> {
  return linkedin.unschedule(id);
}

export async function publishNow(id: string): Promise<ActionResult> {
  return linkedin.publishNow(id);
}

export async function disconnectLinkedin(): Promise<ActionResult> {
  return linkedin.disconnect("linkedin_accounts");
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
