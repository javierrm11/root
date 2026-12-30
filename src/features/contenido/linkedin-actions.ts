"use server";

import { invalid, mutate, type ActionResult } from "@/lib/actions";
import { removePaths } from "@/lib/storage";
import { must, type Db } from "@/lib/supabase/server";
import type { LinkedinPost } from "@/lib/types";
import { getLinkedinAccount, publishClaimed, releaseStaleClaim } from "./linkedin-publish";
import { bulkSchedule, publishInstant, scheduleError } from "./linkedin-publish-logic";

// Lo que el usuario hace con un post de LinkedIn en la app (specs 015 y 023). Claude no puede borrar, marcar como
// publicado, programar ni publicar.

const NOT_AVAILABLE = "Este post ya está publicado o se está publicando";

/** Marca el post como publicado (ahora) o lo vuelve a pendiente. */
export async function setPostPublished(id: string, done: boolean): Promise<ActionResult> {
  return mutate(({ supabase }) =>
    supabase
      .from("linkedin_posts")
      .update({ published_at: done ? new Date().toISOString() : null, scheduled_at: null, claimed_at: null, publish_error: null, ...(done ? {} : { linkedin_urn: null }) })
      .eq("id", id),
  );
}

/** Apunta la hora de salida si el post sigue libre (ni publicado ni publicándose); si no, `data` es null. */
const markScheduled = (supabase: Db, id: string, instant: Date) =>
  supabase
    .from("linkedin_posts")
    .update({ scheduled_at: instant.toISOString(), publish_error: null })
    .eq("id", id)
    .is("published_at", null)
    .is("claimed_at", null)
    .select("id")
    .maybeSingle();

/** «Programar»: se publicará solo el día y la hora del post. */
export async function schedulePost(id: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const post = await supabase
      .from("linkedin_posts")
      .select("publish_date, publish_time")
      .eq("id", id)
      .maybeSingle()
      .then(must<Pick<LinkedinPost, "publish_date" | "publish_time"> | null>);
    if (!post) return invalid("Post no encontrado");
    const account = await getLinkedinAccount();
    const instant = publishInstant(post.publish_date, post.publish_time);
    const problem = scheduleError(account?.expiresAt ?? null, instant);
    if (problem) return invalid(problem);
    await releaseStaleClaim(supabase, id);
    const updated = await markScheduled(supabase, id, instant);
    if (updated.error) return { error: updated.error };
    if (!updated.data) return invalid(NOT_AVAILABLE);
  });
}

/**
 * «Programar todas»: cada post sale solo su día y a su hora. Recibe los ids que el usuario tenía en pantalla, para no
 * programar uno que Claude haya guardado después y que aún no ha visto.
 */
export async function schedulePosts(ids: string[]): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const [posts, account] = await Promise.all([
      supabase.from("linkedin_posts").select("*").in("id", ids).then(must<LinkedinPost[]>),
      getLinkedinAccount(),
    ]);
    if (!account || account.expired) return invalid("Vuelve a conectar LinkedIn en Ajustes");
    const { ready } = bulkSchedule(posts, account.expiresAt);
    if (!ready.length) return invalid("No hay publicaciones que programar");
    const results = await Promise.all(ready.map((p) => markScheduled(supabase, p.id, publishInstant(p.publish_date, p.publish_time))));
    const failed = results.filter((r) => r.error).length;
    if (failed) return invalid(`No se pudieron programar ${failed} de ${ready.length}. Recarga la pantalla y vuelve a intentarlo`);
  });
}

export async function unschedulePost(id: string): Promise<ActionResult> {
  return mutate(({ supabase }) => supabase.from("linkedin_posts").update({ scheduled_at: null }).eq("id", id).is("published_at", null));
}

/** «Publicar ahora». Si LinkedIn falla no devuelve error: el motivo queda en la tarjeta y llega el aviso. */
export async function publishNow(id: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const account = await getLinkedinAccount();
    if (!account || account.expired) return invalid("Vuelve a conectar LinkedIn en Ajustes");
    await releaseStaleClaim(supabase, id);
    const claimed = await supabase
      .from("linkedin_posts")
      .update({ claimed_at: new Date().toISOString(), publish_error: null })
      .eq("id", id)
      .is("published_at", null)
      .is("claimed_at", null)
      .select("*")
      .maybeSingle()
      .then(must<LinkedinPost | null>);
    if (!claimed) return invalid(NOT_AVAILABLE);
    await publishClaimed(claimed);
  });
}

/** Quita el permiso guardado y la programación de lo pendiente. */
export async function disconnectLinkedin(): Promise<ActionResult> {
  return mutate(async ({ supabase, userId }) => {
    const posts = await supabase.from("linkedin_posts").update({ scheduled_at: null }).is("published_at", null).not("scheduled_at", "is", null);
    if (posts.error) return { error: posts.error };
    return supabase.from("linkedin_accounts").delete().eq("user_id", userId);
  });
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
