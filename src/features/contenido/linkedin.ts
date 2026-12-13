import "server-only";
import { randomUUID } from "node:crypto";
import { drawSvgToPng } from "@/features/estudios/figures";
import { todayISO, formatTime } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { removePaths, signPaths } from "@/lib/storage";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { LinkedinPost } from "@/lib/types";
import { LinkedinPostInput, postDayError } from "./linkedin-input";

// Publicaciones de LinkedIn (spec 015): guardado y lectura. Las escribe Claude por MCP, en silencio (sin avisos).

/** Carpeta del bucket `files` donde van las imágenes de los posts, dentro de la del usuario. */
const FOLDER = "linkedin";
/** Publicados que se le enseñan a Claude: los más recientes. */
const PUBLISHED_FOR_CLAUDE = 10;

const NOT_FOUND = "Post no encontrado";

/**
 * Crea (sin `id`) o edita (con `id`) un post. Orden pensado para no dejar archivos sueltos: se dibuja el PNG, se sube,
 * se escribe la fila (si falla se borra el PNG nuevo) y solo entonces se borra el PNG anterior si se ha sustituido.
 * Con `id` y sin SVG, la imagen y el motivo se conservan. Editar no cambia si estaba publicado.
 */
export async function savePost(input: LinkedinPostInput): Promise<{ error: string } | { id: string; aviso?: string }> {
  const parsed = LinkedinPostInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id: editId, titulo, texto, dia, hora, motivo, imagen_svg, imagen_descripcion } = parsed.data;

  const { supabase, userId } = await requireUser();
  const dayError = postDayError(dia, todayISO());
  if (dayError) return { error: dayError };

  let previousPath: string | null = null;
  if (editId) {
    const existing = await supabase.from("linkedin_posts").select("id, image_path").eq("id", editId).maybeSingle().then(must<Pick<LinkedinPost, "id" | "image_path"> | null>);
    if (!existing) return { error: NOT_FOUND };
    previousPath = existing.image_path;
  }

  let newPath: string | null = null;
  if (imagen_svg) {
    let png: Buffer;
    try {
      png = await drawSvgToPng(imagen_svg);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo dibujar el SVG" };
    }
    newPath = `${userId}/${FOLDER}/${randomUUID()}.png`;
    const uploaded = await supabase.storage.from(FILES_BUCKET).upload(newPath, png, { contentType: "image/png" });
    if (uploaded.error) return { error: uploaded.error.message };
  }

  const id = editId ?? randomUUID();
  const fields = {
    title: titulo,
    body: texto,
    publish_date: dia,
    publish_time: hora,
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
    .eq("publish_date", dia)
    .is("published_at", null)
    .neq("id", id)
    .order("publish_time")
    .order("created_at")
    .limit(1)
    .maybeSingle()
    .then(must<Pick<LinkedinPost, "title"> | null>);
  return other ? { id, aviso: `Ya hay otro post pendiente ese día: «${other.title}»` } : { id };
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
  }));
}

export type LinkedinPostState = "pendiente" | "paso" | "publicado";

/** Lo que pinta la pestaña: pendientes por fecha (el más próximo arriba), luego publicados (el más reciente arriba). */
export async function getLinkedinPosts(): Promise<Array<LinkedinPost & { imageUrl: string | null; state: LinkedinPostState }>> {
  const { supabase } = await requireUser();
  const today = todayISO();
  const posts = await supabase
    .from("linkedin_posts")
    .select("*")
    .order("publish_date")
    .order("publish_time")
    .then(must<LinkedinPost[]>);
  const urls = await signPaths(supabase, posts.map((p) => p.image_path));
  const stateOf = (p: LinkedinPost): LinkedinPostState => (p.published_at ? "publicado" : p.publish_date < today ? "paso" : "pendiente");
  const withState = posts.map((p) => ({ ...p, imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null, state: stateOf(p) }));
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
    .select("title, publish_time")
    .eq("publish_date", day)
    .is("published_at", null)
    .order("publish_time")
    .then(must<Array<Pick<LinkedinPost, "title" | "publish_time">>>);
}
