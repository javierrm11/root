import "server-only";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { GlobalFonts, createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import { getDocumentProxy, renderPageAsImage } from "unpdf";
import { FILES_BUCKET } from "@/lib/env";
import { signPaths } from "@/lib/storage";
import { requireUser, type Db } from "@/lib/supabase/server";
import { FIGURE_FONT, MAX_SIDE, figureMarkdown, prepareSvg, type CropInput } from "./figure-input";

// Figuras que pone Claude en guías y ejercicios: páginas del boletín, recortes y dibujos, siempre en PNG.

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
  registerFonts();
  const pdf = await getDocumentProxy(bytes);
  if (page > pdf.numPages) throw new Error(`El archivo tiene ${pdf.numPages} páginas`);
  const png = await renderPageAsImage(pdf, page, { canvasImport: () => import("@napi-rs/canvas"), width });
  return { name: file.name as string, pages: pdf.numPages, image: await loadImage(Buffer.from(png)) };
}

/** Lo que ve Claude antes de recortar. */
export async function viewPage(fileId: string, page: number) {
  const { name, pages, image } = await loadPage(fileId, page, PREVIEW_WIDTH);
  return {
    text: `${name} · página ${page} de ${pages}. Para recortar, da x, y, ancho y alto como fracciones de esta imagen (0 a 1).`,
    imagen: { data: toPng(image, undefined, PREVIEW_WIDTH).toString("base64"), mimeType: "image/png" },
  };
}

async function saveFigure(typeId: string, png: Buffer, description: string, source: "recorte" | "dibujo") {
  const { supabase, userId } = await requireUser();
  const { data: type } = await supabase.from("exercise_types").select("id").eq("id", typeId).maybeSingle();
  if (!type) throw new Error("Tipo de ejercicio no encontrado");
  const id = randomUUID();
  const path = `${userId}/figuras/${id}.png`;
  const { error: uploadError } = await supabase.storage.from(FILES_BUCKET).upload(path, png, { contentType: "image/png" });
  if (uploadError) throw new Error(uploadError.message);
  const { error } = await supabase.from("study_figures").insert({ id, exercise_type_id: typeId, storage_path: path, description, source });
  if (error) {
    await supabase.storage.from(FILES_BUCKET).remove([path]);
    throw new Error(error.message);
  }
  return { id, markdown: figureMarkdown(description, id), mensaje: "Figura guardada. Pega este texto donde quieras que salga." };
}

export async function saveCrop(typeId: string, fileId: string, page: number, crop: CropInput, description: string) {
  const { image } = await loadPage(fileId, page, MAX_SIDE * 1.5);
  const area = {
    x: Math.round(crop.x * image.width),
    y: Math.round(crop.y * image.height),
    width: Math.round(Math.min(crop.ancho, 1 - crop.x) * image.width),
    height: Math.round(Math.min(crop.alto, 1 - crop.y) * image.height),
  };
  return saveFigure(typeId, toPng(image, area), description, "recorte");
}

export async function saveDrawing(typeId: string, svg: string, description: string) {
  registerFonts();
  const image = await loadImage(Buffer.from(prepareSvg(svg))).catch(() => {
    throw new Error("No se pudo dibujar el SVG: revisa que esté bien formado");
  });
  return saveFigure(typeId, toPng(image), description, "dibujo");
}

/** id → URL temporal de las figuras de un tipo de ejercicio, para pintar su Markdown. */
export async function figureUrls(supabase: Db, typeId: string): Promise<Record<string, string>> {
  const { data } = await supabase.from("study_figures").select("id, storage_path").eq("exercise_type_id", typeId);
  const urls = await signPaths(supabase, (data ?? []).map((f) => f.storage_path));
  return Object.fromEntries((data ?? []).flatMap((f) => (urls.has(f.storage_path) ? [[f.id, urls.get(f.storage_path)!]] : [])));
}

const FIGURE_SCOPE = {
  type: ["storage_path", "exercise_type_id"],
  topic: ["storage_path, exercise_types!inner(topic_id)", "exercise_types.topic_id"],
  subject: ["storage_path, exercise_types!inner(topics!inner(subject_id))", "exercise_types.topics.subject_id"],
} as const;

/** Archivos de las figuras que desaparecen al borrar un tipo, un tema o una asignatura. */
export async function figurePaths(supabase: Db, scope: keyof typeof FIGURE_SCOPE, id: string) {
  const [columns, filter] = FIGURE_SCOPE[scope];
  const { data } = await supabase.from("study_figures").select(columns).eq(filter, id);
  return ((data ?? []) as unknown as Array<{ storage_path: string }>).map((f) => f.storage_path);
}
