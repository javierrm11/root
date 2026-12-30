// Figuras de Claude: esquemas, seguridad del SVG y cómo se citan en el Markdown. Puro (sin servidor).
import { z } from "zod";

/** Fuente incluida en assets/fonts: en Vercel no hay fuentes del sistema. */
export const FIGURE_FONT = "RootFig";
/** Lado máximo del PNG. */
export const MAX_SIDE = 1400;
const MIN_CROP = 0.02;
const MAX_SVG = 100_000;

const fraction = z.number().min(0).max(1);

export const CropInput = z
  .object({
    x: fraction.describe("Borde izquierdo, de 0 a 1 del ancho de la página"),
    y: fraction.describe("Borde superior, de 0 a 1 del alto"),
    ancho: z.number().min(MIN_CROP).max(1),
    alto: z.number().min(MIN_CROP).max(1),
  })
  .refine((c) => c.x + c.ancho <= 1.001 && c.y + c.alto <= 1.001, "El recorte se sale de la página");
export type CropInput = z.infer<typeof CropInput>;

export const DescriptionInput = z.string().trim().min(1).max(200).describe("Qué se ve en la figura (texto alternativo)");

/** Sin código ni nada que se cargue de fuera. */
export function isSafeSvg(svg: string) {
  if (!/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(svg)) return false;
  if (/<\s*(script|foreignObject|iframe)|<!DOCTYPE|<!ENTITY|@import|\\/i.test(svg)) return false;
  const links = [...svg.matchAll(/\bhref\s*=\s*(["'])([\s\S]*?)\1/gi)].map((m) => m[2]);
  const urls = [...svg.matchAll(/url\(\s*["']?([^"')]*)/gi)].map((m) => m[1]);
  return [...links, ...urls].every((target) => /^(#|data:image\/(png|jpe?g);)/i.test(target.trim()));
}

const rootTag = (svg: string) => svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i"))?.[2];

/** Tamaño del dibujo según su viewBox o, si no lo tiene, su width y height. */
function boxOf(svg: string) {
  const tag = rootTag(svg);
  const box = attribute(tag, "viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (box?.length === 4 && box[2] > 0 && box[3] > 0) return { viewBox: box.join(" "), width: box[2], height: box[3] };
  const width = parseFloat(attribute(tag, "width") ?? "");
  const height = parseFloat(attribute(tag, "height") ?? "");
  return width > 0 && height > 0 ? { viewBox: `0 0 ${width} ${height}`, width, height } : null;
}

export const SvgInput = z
  .string()
  .max(MAX_SVG, "El SVG es demasiado grande")
  .refine(isSafeSvg, "SVG no válido: sin scripts ni referencias externas")
  .refine((svg) => boxOf(svg) !== null, "El SVG necesita viewBox (o width y height)")
  .describe("Dibujo SVG completo con viewBox. Sin scripts ni imágenes externas. Usa trazos oscuros: el fondo es blanco");

/** Deja el SVG listo para convertir: nuestra fuente en todo el texto y un tamaño grande y nítido. */
export function prepareSvg(svg: string, font = FIGURE_FONT) {
  const box = boxOf(svg);
  if (!box) throw new Error("El SVG necesita viewBox (o width y height)");
  const scale = Math.min(MAX_SIDE / box.width, MAX_SIDE / box.height);
  const size = `width="${Math.round(box.width * scale)}" height="${Math.round(box.height * scale)}" viewBox="${box.viewBox}"`;
  const clean = svg
    .replace(/\sfont-family\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/font-family\s*:\s*[^;"}<]+;?/gi, "");
  const tag = rootTag(clean);
  const rest = tag.replace(/\s(width|height|viewBox)\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/^<svg/i, "");
  return clean.replace(tag, `<svg ${size} font-family="${font}"${rest}`);
}

const SCHEME = "figura:";
export const figureMarkdown = (description: string, id: string) => `![${description.replace(/[[\]]/g, "")}](${SCHEME}${id})`;
/** El id si la URL cita una figura; null si es otra cosa. */
export const figureId = (url: string) => (url.startsWith(SCHEME) ? url.slice(SCHEME.length) : null);

const FIGURE_UUID = /figura:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

/**
 * uuid citados como figura:<id>, sin repetidos (sin distinguir mayúsculas), en orden de aparición y tal como se
 * escribieron. Lo que no es un uuid se descarta: así nunca llega a Postgres (columna uuid) un id inválido.
 */
export function figureIds(markdown: string): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const [, id] of markdown.matchAll(FIGURE_UUID)) {
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(id);
  }
  return ids;
}
