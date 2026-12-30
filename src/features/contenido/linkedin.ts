import "server-only";
import { randomUUID } from "node:crypto";
import { todayISO, formatTime } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { removePaths, signPaths } from "@/lib/storage";
import { isOwnerEmail } from "@/lib/supabase/owner";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { LinkedinPost } from "@/lib/types";
import { drawLinkedinImage, OWNER_SIGNATURE } from "./linkedin-image";
import { LinkedinPostInput, postDayError } from "./linkedin-input";
import { failureReason, postState, publishAction, publishInstant, type LinkedinPostState, type PublishAction } from "./linkedin-publish-logic";

// Publicaciones de LinkedIn (spec 015): guardado y lectura. Las escribe Claude por MCP, en silencio (sin avisos).

/** Carpeta del bucket `files` donde van las imágenes de los posts, dentro de la del usuario. */
const FOLDER = "linkedin";
/** Publicados que se le enseñan a Claude: los más recientes. */
const PUBLISHED_FOR_CLAUDE = 10;

const NOT_FOUND = "Post no encontrado";

/**
 * Crea (sin `id`) o edita (con `id`) un post. Orden pensado para no dejar archivos sueltos: se dibuja la imagen, se sube,
 * se escribe la fila (si falla se borra la imagen nueva) y solo entonces se borra la anterior si se ha sustituido.
 * Con `id` se conserva todo lo que no llega. Editar no cambia si estaba publicado.
 */
export async function savePost(input: LinkedinPostInput): Promise<{ error: string } | { id: string; aviso?: string }> {
  const parsed = LinkedinPostInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id: editId, titulo, texto, dia, hora, motivo, imagen, imagen_svg, imagen_descripcion } = parsed.data;

  const { supabase, userId, email } = await requireUser();
  const dayError = dia ? postDayError(dia, todayISO()) : null;
  if (dayError) return { error: dayError };

  let day = dia;
  let previousPath: string | null = null;
  let wasScheduled = false;
  if (editId) {
    type Existing = Pick<LinkedinPost, "image_path" | "publish_date" | "published_at" | "scheduled_at" | "claimed_at" | "publish_error">;
    const existing = await supabase
      .from("linkedin_posts")
      .select("image_path, publish_date, published_at, scheduled_at, claimed_at, publish_error")
      .eq("id", editId)
      .maybeSingle()
      .then(must<Existing | null>);
    if (!existing) return { error: NOT_FOUND };
    if (postState(existing) === "publicando") return { error: "Se está publicando ahora mismo: espera un momento" };
    day ??= existing.publish_date;
    previousPath = existing.image_path;
    wasScheduled = Boolean(existing.scheduled_at) && !existing.published_at;
  }

  let newPath: string | null = null;
  if (imagen || imagen_svg) {
    let file: Buffer;
    try {
      file = await drawLinkedinImage(imagen ?? { tipo: "dibujo" }, isOwnerEmail(email) ? OWNER_SIGNATURE : null, imagen_svg);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo dibujar la imagen" };
    }
    newPath = `${userId}/${FOLDER}/${randomUUID()}.jpg`;
    const uploaded = await supabase.storage.from(FILES_BUCKET).upload(newPath, file, { contentType: "image/jpeg" });
    if (uploaded.error) return { error: uploaded.error.message };
  }

  const id = editId ?? randomUUID();
  const fields = {
    // Al editar, lo que no llega va como undefined y no se toca.
    title: titulo,
    body: texto,
    publish_date: dia,
    publish_time: hora,
    // Editar quita la programación: solo se publica el texto que el usuario aprobó (spec 023).
    ...(editId ? { scheduled_at: null, claimed_at: null, publish_error: null } : {}),
    // Al editar, un motivo que no llega se conserva; uno vacío lo quita.
    ...(editId && motivo === undefined ? {} : { reason: motivo || null }),
    ...(newPath ? { image_path: newPath, image_alt: imagen_descripcion ?? null } : {}),
  };
  const written = editId
    ? await supabase.from("linkedin_posts").update(fields).eq("id", id).select("id").maybeSingle()
    : await supabase.from("linkedin_posts").insert({ id, ...fields }).select("id").maybeSingle();
  if (written.error || !written.data) {
    await removePaths(supabase, [newPath]);
    return { error: written.error?.message ?? NOT_FOUND };
  }
  if (newPath && previousPath && previousPath !== newPath) await removePaths(supabase, [previousPath]);

  // ¿Hay otro post pendiente ese mismo día? Se guarda igual, pero se le avisa a Claude.
  const other = await supabase
    .from("linkedin_posts")
    .select("title")
    .eq("publish_date", day!)
    .is("published_at", null)
    .neq("id", id)
    .order("publish_time")
    .order("created_at")
    .limit(1)
    .maybeSingle()
    .then(must<Pick<LinkedinPost, "title"> | null>);
  const avisos = [
    wasScheduled ? "Estaba programado y ya no lo está: el usuario tiene que volver a pulsar «Programar»" : null,
    other ? `Ya hay otro post pendiente ese día: «${other.title}»` : null,
  ].filter(Boolean);
  return avisos.length ? { id, aviso: avisos.join(". ") } : { id };
}

/** ver_posts_linkedin: todos los pendientes (por día y hora) y los últimos publicados, con el texto completo. */
export async function listPostsForClaude() {
  const { supabase } = await requireUser();
  const [pending, published] = await Promise.all([
    supabase
      .from("linkedin_posts")
      .select("*")
      .is("published_at", null)
      .order("publish_date")
      .order("publish_time")
      .then(must<LinkedinPost[]>),
    supabase
      .from("linkedin_posts")
      .select("*")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(PUBLISHED_FOR_CLAUDE)
      .then(must<LinkedinPost[]>),
  ]);
  return [...pending, ...published].map((p) => ({
    id: p.id,
    titulo: p.title,
    texto: p.body,
    dia: p.publish_date,
    hora: formatTime(p.publish_time),
    motivo: p.reason,
    tiene_imagen: Boolean(p.image_path),
    publicado: Boolean(p.published_at),
    publicado_el: p.published_at,
    ...(p.scheduled_at && !p.published_at ? { programado: true } : {}),
  }));
}

export type LinkedinPostView = LinkedinPost & {
  imageUrl: string | null;
  state: LinkedinPostState;
  /** Botón de publicación que toca (spec 023). */
  action: PublishAction;
  /** Por qué no se publicó, si ha fallado. */
  failure: string | null;
};

/** Lo que pinta la pestaña: pendientes por fecha (el más próximo arriba), luego publicados (el más reciente arriba). */
export async function getLinkedinPosts(): Promise<LinkedinPostView[]> {
  const { supabase } = await requireUser();
  const now = new Date();
  const posts = await supabase
    .from("linkedin_posts")
    .select("*")
    .order("publish_date")
    .order("publish_time")
    .then(must<LinkedinPost[]>);
  const urls = await signPaths(supabase, posts.map((p) => p.image_path));
  const withState = posts.map((p) => {
    const state = postState(p, now);
    return {
      ...p,
      imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null,
      state,
      action: publishAction(state, publishInstant(p.publish_date, p.publish_time), now),
      failure: state === "fallo" ? failureReason(p) : null,
    };
  });
  const pending = withState.filter((p) => p.state !== "publicado");
  const published = withState
    .filter((p) => p.state === "publicado")
    .sort((a, b) => new Date(b.published_at!).getTime() - new Date(a.published_at!).getTime());
  return [...pending, ...published];
}

/** Posts pendientes de un día (para el resumen de la mañana), por hora. */
export async function postsOn(supabase: Db, day: string) {
  return supabase
    .from("linkedin_posts")
    .select("title, publish_time, scheduled_at")
    .eq("publish_date", day)
    .is("published_at", null)
    .order("publish_time")
    .then(must<Array<Pick<LinkedinPost, "title" | "publish_time" | "scheduled_at">>>);
}
