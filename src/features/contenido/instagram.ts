import "server-only";
import { randomUUID } from "node:crypto";
import { formatTime, todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { removePaths, signPaths } from "@/lib/storage";
import { isOwnerEmail } from "@/lib/supabase/owner";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { InstagramPost } from "@/lib/types";
import { clashes, designFileName, designOf, pickDesign } from "./instagram-design";
import { drawSlide } from "./instagram-image";
import { InstagramPostInput, SALES_BRIEF } from "./instagram-input";
import { OWNER_SIGNATURE } from "./linkedin-image";
import { postDayError } from "./linkedin-input";
import { failureReason, postState, publishAction, publishInstant, type LinkedinPostState, type PublishAction } from "./linkedin-publish-logic";

// Publicaciones de Instagram (spec 026): guardado y lectura. Las escribe Claude por MCP, en silencio (sin avisos).

const FOLDER = "instagram";
/** Publicados que se le enseñan a Claude: los más recientes. */
const PUBLISHED_FOR_CLAUDE = 15;
type DesignRow = Pick<InstagramPost, "id" | "publish_date" | "publish_time" | "image_paths">;
const NOT_FOUND = "Post no encontrado";

/**
 * Crea (sin `id`) o edita (con `id`) un post. Se dibujan y suben las imágenes, se escribe la fila (si falla se borran las
 * nuevas) y solo entonces se borran las que se han sustituido.
 */
export async function saveInstagramPost(input: InstagramPostInput): Promise<{ error: string } | { id: string; aviso?: string }> {
  const parsed = InstagramPostInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id: editId, titulo, servicio, texto, diapositivas, dia, hora, motivo } = parsed.data;
  const { supabase, userId, email } = await requireUser();
  const dayError = dia ? postDayError(dia, todayISO()) : null;
  if (dayError) return { error: dayError };

  let existing: InstagramPost | null = null;
  if (editId) {
    existing = await supabase.from("instagram_posts").select("*").eq("id", editId).maybeSingle().then(must<InstagramPost | null>);
    if (!existing) return { error: NOT_FOUND };
    if (existing.published_at) return { error: "Ese post ya está publicado" };
    if (postState(existing) === "publicando") return { error: "Se está publicando ahora mismo: espera un momento" };
  }

  const around = await supabase.from("instagram_posts").select("id, publish_date, publish_time, image_paths").then(must<DesignRow[]>);
  const slot = { id: editId ?? null, day: dia ?? existing!.publish_date, time: hora ?? existing!.publish_time };
  let paths: string[] = [];
  if (diapositivas) {
    const { design, look } = pickDesign(around, slot);
    const signature = isOwnerEmail(email) ? OWNER_SIGNATURE : null;
    // De una en una: cada imagen ocupa bastante memoria mientras se dibuja.
    const files: Buffer[] = [];
    for (const [i, slide] of diapositivas.entries()) files.push(await drawSlide(slide.imagen, signature, { design, look, index: i + 1, total: diapositivas.length }));
    paths = files.map(() => `${userId}/${FOLDER}/${designFileName(design, look, randomUUID())}`);
    const uploads = await Promise.all(files.map((file, i) => supabase.storage.from(FILES_BUCKET).upload(paths[i], file, { contentType: "image/jpeg" })));
    const failed = uploads.find((u) => u.error);
    if (failed?.error) {
      await removePaths(supabase, paths);
      return { error: failed.error.message };
    }
  }

  const id = editId ?? randomUUID();
  const fields = {
    // Al editar, lo que no llega va como undefined y no se toca.
    title: titulo,
    service: servicio,
    body: texto,
    publish_date: dia,
    publish_time: hora,
    ...(editId && motivo === undefined ? {} : { reason: motivo || null }),
    // Editar quita la programación: solo se publica lo que el usuario aprobó.
    ...(editId ? { scheduled_at: null, claimed_at: null, publish_error: null } : {}),
    ...(diapositivas ? { image_paths: paths, image_alts: diapositivas.map((d) => d.descripcion) } : {}),
  };
  const written = editId
    ? await supabase.from("instagram_posts").update(fields).eq("id", id).select("id").maybeSingle()
    : await supabase.from("instagram_posts").insert({ id, ...fields }).select("id").maybeSingle();
  if (written.error || !written.data) {
    await removePaths(supabase, paths);
    return { error: written.error?.message ?? NOT_FOUND };
  }
  if (paths.length && existing) await removePaths(supabase, existing.image_paths);

  const day = dia ?? existing!.publish_date;
  const other = (await pendingOn(supabase, day)).find((p) => p.id !== id);
  const avisos = [
    existing?.scheduled_at ? "Estaba programado y ya no lo está: el usuario tiene que volver a pulsar «Programar»" : null,
    other ? `Ya hay otro post de Instagram pendiente ese día: «${other.title}»` : null,
    !diapositivas && clashes(around, slot) ? "Queda junto a otro post con el mismo diseño: manda otra vez sus diapositivas y root le pondrá uno distinto" : null,
  ].filter(Boolean);
  return avisos.length ? { id, aviso: avisos.join(". ") } : { id };
}

/** Posts pendientes de un día, por hora (para el resumen de la mañana). */
export const pendingOn = (supabase: Db, day: string) =>
  supabase
    .from("instagram_posts")
    .select("id, title, publish_time, scheduled_at")
    .eq("publish_date", day)
    .is("published_at", null)
    .order("publish_time")
    .then(must<Array<Pick<InstagramPost, "id" | "title" | "publish_time" | "scheduled_at">>>);

/** ver_posts_instagram: la oferta (solo la del dueño), todos los pendientes y los últimos publicados. */
export async function listInstagramForClaude() {
  const { supabase, email } = await requireUser();
  const posts = await supabase.from("instagram_posts").select("*").order("publish_date").order("publish_time").then(must<InstagramPost[]>);
  const published = posts
    .filter((p) => p.published_at)
    .sort((a, b) => b.published_at!.localeCompare(a.published_at!))
    .slice(0, PUBLISHED_FOR_CLAUDE);
  return {
    hoy: todayISO(),
    oferta: isOwnerEmail(email) ? SALES_BRIEF : null,
    posts: [...posts.filter((p) => !p.published_at), ...published].map((p) => ({
      id: p.id,
      titulo: p.title,
      servicio: p.service,
      texto: p.body,
      diapositivas: p.image_alts,
      diseno: designOf(p.image_paths[0] ?? null)?.design ?? null,
      dia: p.publish_date,
      hora: formatTime(p.publish_time),
      motivo: p.reason,
      publicado: Boolean(p.published_at),
      ...(p.scheduled_at && !p.published_at ? { programado: true } : {}),
    })),
  };
}

export type InstagramPostView = InstagramPost & {
  images: Array<{ url: string; alt: string }>;
  state: LinkedinPostState;
  action: PublishAction;
  failure: string | null;
};

/** Lo que pinta la pestaña: pendientes por fecha, luego publicados (el más reciente arriba). */
export async function getInstagramPosts(): Promise<InstagramPostView[]> {
  const { supabase } = await requireUser();
  const now = new Date();
  const posts = await supabase.from("instagram_posts").select("*").order("publish_date").order("publish_time").then(must<InstagramPost[]>);
  const urls = await signPaths(supabase, posts.flatMap((p) => p.image_paths));
  const views = posts.map((p) => {
    const state = postState(p, now);
    return {
      ...p,
      images: p.image_paths.flatMap((path, i) => (urls.has(path) ? [{ url: urls.get(path)!, alt: p.image_alts[i] ?? "" }] : [])),
      state,
      action: publishAction(state, publishInstant(p.publish_date, p.publish_time), now),
      failure: state === "fallo" ? failureReason(p) : null,
    };
  });
  return [...views.filter((p) => p.state !== "publicado"), ...views.filter((p) => p.state === "publicado").sort((a, b) => b.published_at!.localeCompare(a.published_at!))];
}
