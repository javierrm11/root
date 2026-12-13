import "server-only";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { GlobalFonts, createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import { getDocumentProxy, renderPageAsImage } from "unpdf";
import { FILES_BUCKET } from "@/lib/env";
import { signPaths } from "@/lib/storage";
import { requireUser, type Db } from "@/lib/supabase/server";
import { FIGURE_FONT, MAX_SIDE, figureMarkdown, prepareSvg, type CropInput } from "./figure-input";

// Figuras que pone Claude en guías, ejercicios y resúmenes de tema: páginas del boletín, recortes y dibujos, siempre en PNG.

/** Ancho de la página que ve Claude (menos gasta menos contexto). */
const PREVIEW_WIDTH = 1000;

let fontReady = false;
function registerFonts() {
  if (fontReady) return;
  for (const file of ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"]) {
    if (!GlobalFonts.registerFromPath(join(process.cwd(), "assets", "fonts", file), FIGURE_FONT)) {
      throw new Error("No se pudo cargar la fuente de las figuras");
    }
  }
  fontReady = true;
}

/** Dibuja (un trozo de) una imagen sobre blanco y devuelve el PNG. */
function toPng(image: Image, area = { x: 0, y: 0, width: image.width, height: image.height }, maxSide = MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height));
  const width = Math.max(1, Math.round(area.width * scale));
  const height = Math.max(1, Math.round(area.height * scale));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height);
  return canvas.toBuffer("image/png");
}

/** Página de un PDF dibujada al ancho pedido; `image` es null si el PDF no llega a esa página. */
async function renderPdfPage(bytes: Uint8Array, page: number, width: number) {
  registerFonts();
  const pdf = await getDocumentProxy(bytes);
  if (page > pdf.numPages) return { pages: pdf.numPages, image: null };
  const png = await renderPageAsImage(pdf, page, { canvasImport: () => import("@napi-rs/canvas"), width });
  return { pages: pdf.numPages, image: await loadImage(Buffer.from(png)) };
}

/** Página de un PDF ya descargado, en PNG (base64) para que la vea Claude; `data` es null si no existe. */
export async function previewPdfPage(bytes: Uint8Array, page: number) {
  const { pages, image } = await renderPdfPage(bytes, page, PREVIEW_WIDTH);
  return { pages, data: image && toPng(image, undefined, PREVIEW_WIDTH).toString("base64") };
}

/** Una página de un PDF (o la foto subida, que es su única página) como imagen. */
async function loadPage(fileId: string, page: number, width: number) {
  const { supabase } = await requireUser();
  const { data: file } = await supabase.from("study_files").select("name, storage_path, mime_type").eq("id", fileId).maybeSingle();
  if (!file) throw new Error("Archivo no encontrado");
  const isPdf = file.mime_type === "application/pdf";
  if (!isPdf && !file.mime_type?.startsWith("image/")) throw new Error("Solo se pueden ver PDF e imágenes");
  const { data, error } = await supabase.storage.from(FILES_BUCKET).download(file.storage_path);
  if (error || !data) throw new Error("No se pudo descargar el archivo");
  const bytes = new Uint8Array(await data.arrayBuffer());

  if (!isPdf) {
    if (page !== 1) throw new Error("Una imagen solo tiene la página 1");
    return { name: file.name as string, pages: 1, image: await loadImage(Buffer.from(bytes)) };
  }
  const { pages, image } = await renderPdfPage(bytes, page, width);
  if (!image) throw new Error(`El archivo tiene ${pages} páginas`);
  return { name: file.name as string, pages, image };
}

/** Lo que ve Claude antes de recortar. */
export async function viewPage(fileId: string, page: number) {
  const { name, pages, image } = await loadPage(fileId, page, PREVIEW_WIDTH);
  return {
    text: `${name} · página ${page} de ${pages}. Para recortar, da x, y, ancho y alto como fracciones de esta imagen (0 a 1).`,
    imagen: { data: toPng(image, undefined, PREVIEW_WIDTH).toString("base64"), mimeType: "image/png" },
  };
}

/** De quién cuelga una figura: de un tipo de ejercicio (guía y tandas) o de un tema (su resumen). Uno y solo uno. */
export type FigureOwner = { exerciseTypeId?: string | null; topicId?: string | null };
export type SavedFigure = { id: string; markdown: string; mensaje: string };
type OwnerColumns = { exercise_type_id: string } | { topic_id: string };

/** Comprueba el dueño antes de cargar, descargar o dibujar nada: que venga uno solo y que exista (RLS). */
async function figureOwner(owner: FigureOwner): Promise<OwnerColumns> {
  const typeId = owner.exerciseTypeId || null;
  const topicId = owner.topicId || null;
  if (Boolean(typeId) === Boolean(topicId)) throw new Error("Indica exercise_type_id o topic_id (uno de los dos)");
  const { supabase } = await requireUser();
  if (typeId) {
    const { data } = await supabase.from("exercise_types").select("id").eq("id", typeId).maybeSingle();
    if (!data) throw new Error("Tipo de ejercicio no encontrado");
    return { exercise_type_id: typeId };
  }
  const { data } = await supabase.from("topics").select("id").eq("id", topicId!).maybeSingle();
  if (!data) throw new Error("Tema no encontrado");
  return { topic_id: topicId! };
}

async function saveFigure(owner: OwnerColumns, png: Buffer, description: string, source: "recorte" | "dibujo"): Promise<SavedFigure> {
  const { supabase, userId } = await requireUser();
  const id = randomUUID();
  const path = `${userId}/figuras/${id}.png`;
  const { error: uploadError } = await supabase.storage.from(FILES_BUCKET).upload(path, png, { contentType: "image/png" });
  if (uploadError) throw new Error(uploadError.message);
  const { error } = await supabase.from("study_figures").insert({ id, ...owner, storage_path: path, description, source });
  if (error) {
    await supabase.storage.from(FILES_BUCKET).remove([path]);
    throw new Error(error.message);
  }
  return { id, markdown: figureMarkdown(description, id), mensaje: "Figura guardada. Pega este texto donde quieras que salga." };
}

export async function saveCrop(owner: FigureOwner, fileId: string, page: number, crop: CropInput, description: string) {
  const columns = await figureOwner(owner);
  const { image } = await loadPage(fileId, page, MAX_SIDE * 1.5);
  const area = {
    x: Math.round(crop.x * image.width),
    y: Math.round(crop.y * image.height),
    width: Math.round(Math.min(crop.ancho, 1 - crop.x) * image.width),
    height: Math.round(Math.min(crop.alto, 1 - crop.y) * image.height),
  };
  return saveFigure(columns, toPng(image, area), description, "recorte");
}

/** Dibuja un SVG (con nuestra fuente) y devuelve el PNG. Lo usan las figuras de Estudios y las imágenes de LinkedIn. */
export async function drawSvgToPng(svg: string): Promise<Buffer> {
  registerFonts();
  const image = await loadImage(Buffer.from(prepareSvg(svg))).catch(() => {
    throw new Error("No se pudo dibujar el SVG: revisa que esté bien formado");
  });
  return toPng(image);
}

export async function saveDrawing(owner: FigureOwner, svg: string, description: string) {
  const columns = await figureOwner(owner);
  return saveFigure(columns, await drawSvgToPng(svg), description, "dibujo");
}

/** id → URL temporal de las figuras de un tipo de ejercicio, para pintar su Markdown. */
export async function figureUrls(supabase: Db, typeId: string): Promise<Record<string, string>> {
  const { data } = await supabase.from("study_figures").select("id, storage_path").eq("exercise_type_id", typeId);
  const urls = await signPaths(supabase, (data ?? []).map((f) => f.storage_path));
  return Object.fromEntries((data ?? []).flatMap((f) => (urls.has(f.storage_path) ? [[f.id, urls.get(f.storage_path)!]] : [])));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * id → URL temporal de las figuras citadas (las de `figureIds`), sean de un tema o de un tipo. RLS deja fuera las ajenas.
 * El mapa va indexado por el id tal como venía en `ids` (es lo que busca `<Markdown>`), casado sin distinguir mayúsculas.
 */
export async function figureUrlsById(supabase: Db, ids: string[]): Promise<Record<string, string>> {
  const valid = ids.filter((id) => UUID.test(id));
  if (!valid.length) return {};
  const { data } = await supabase.from("study_figures").select("id, storage_path").in("id", valid);
  const urls = await signPaths(supabase, (data ?? []).map((f) => f.storage_path));
  const byId = new Map((data ?? []).flatMap((f) => (urls.has(f.storage_path) ? [[String(f.id).toLowerCase(), urls.get(f.storage_path)!]] : [])));
  return Object.fromEntries(valid.flatMap((id) => (byId.has(id.toLowerCase()) ? [[id, byId.get(id.toLowerCase())!]] : [])));
}

/** Figuras colgadas de un tema (para su resumen), de la más antigua a la más nueva. */
export async function topicFigures(supabase: Db, topicId: string): Promise<Array<{ id: string; description: string }>> {
  const { data } = await supabase.from("study_figures").select("id, description").eq("topic_id", topicId).order("created_at");
  return (data ?? []) as Array<{ id: string; description: string }>;
}

/** Por ámbito: [columnas, filtro] de las figuras de sus tipos y, en tema y asignatura, también las colgadas de sus temas. */
const FIGURE_SCOPE = {
  type: [["storage_path", "exercise_type_id"]],
  topic: [
    ["storage_path, exercise_types!inner(topic_id)", "exercise_types.topic_id"],
    ["storage_path", "topic_id"],
  ],
  subject: [
    ["storage_path, exercise_types!inner(topics!inner(subject_id))", "exercise_types.topics.subject_id"],
    ["storage_path, topics!inner(subject_id)", "topics.subject_id"],
  ],
} as const;

/** Archivos de las figuras que desaparecen al borrar un tipo, un tema o una asignatura. */
export async function figurePaths(supabase: Db, scope: keyof typeof FIGURE_SCOPE, id: string) {
  const results = await Promise.all(
    FIGURE_SCOPE[scope].map(([columns, filter]) => supabase.from("study_figures").select(columns).eq(filter, id)),
  );
  return results.flatMap(({ data }) => ((data ?? []) as unknown as Array<{ storage_path: string }>).map((f) => f.storage_path));
}
