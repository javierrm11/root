"use server";

import { mutate, type ActionResult } from "@/lib/actions";
import { removePaths } from "@/lib/storage";
import { instagram } from "./instagram-publish";

// Lo que el usuario hace con un post de Instagram en la app (spec 026); la lógica es la de social-publish.ts.
// Claude no puede borrar, marcar como publicado, programar ni publicar.

export async function setInstagramPublished(id: string, done: boolean): Promise<ActionResult> {
  return instagram.setPublished(id, done);
}

export async function scheduleInstagramPost(id: string): Promise<ActionResult> {
  return instagram.schedule(id);
}

export async function scheduleInstagramPosts(ids: string[]): Promise<ActionResult> {
  return instagram.scheduleMany(ids);
}

export async function unscheduleInstagramPost(id: string): Promise<ActionResult> {
  return instagram.unschedule(id);
}

export async function publishInstagramNow(id: string): Promise<ActionResult> {
  return instagram.publishNow(id);
}

export async function disconnectInstagram(): Promise<ActionResult> {
  return instagram.disconnect("instagram_accounts");
}

/** Borra el post y sus imágenes (RLS: de una id ajena no encuentra ni borra nada). */
export async function deleteInstagramPost(id: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const { data: post } = await supabase.from("instagram_posts").select("image_paths").eq("id", id).maybeSingle();
    const { error } = await supabase.from("instagram_posts").delete().eq("id", id);
    if (error) return { error };
    await removePaths(supabase, post?.image_paths ?? []);
  });
}
