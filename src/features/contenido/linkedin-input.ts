// Publicaciones de LinkedIn (spec 015): lo que se acepta al guardar un post, cómo se normaliza el texto,
// qué días valen y cómo se enseña el momento de publicarlo. Puro (sin servidor).
import { z } from "zod";
import { SvgInput } from "@/features/estudios/figure-input";
import { capitalize, formatDay, formatTime } from "@/lib/dates";

export const POST_DAY_PASSED = "El día ya pasó: elige hoy o uno posterior";

/** \r\n → \n, sin espacios al final de línea, tres o más saltos pasan a dos y se recortan los extremos. */
export function normalizePostText(text: string): string {
  // Línea a línea (no con una regex de «espacios al final»: es cuadrática con una tirada larga de espacios).
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** YYYY-MM-DD y que la fecha exista (no vale 2026-02-30). */
function isRealDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** El límite de LinkedIn se cuenta con el texto ya normalizado, que es lo que se guarda. */
const PostText = z
  .string()
  // Tope previo a normalizar: no se procesa un texto de tamaño arbitrario (el definitivo es el de después).
  .max(20_000, "El post es demasiado largo (máx. 3 000 letras)")
  .transform(normalizePostText)
  .pipe(z.string().min(1, "Escribe el texto del post").max(3000, "El post es demasiado largo (máx. 3 000 letras)"));

export const LinkedinPostInput = z
  .object({
    id: z.string().uuid().optional().describe("Con id edita ese post; sin id crea uno nuevo"),
    titulo: z.string().trim().min(1, "Ponle un título al post").max(120, "El título es demasiado largo (máx. 120 letras)").describe("Para reconocerlo en la lista (no es parte del post)"),
    texto: PostText.describe("El post completo y listo para pegar en LinkedIn, con una línea en blanco entre párrafos (máx. 3 000 letras)"),
    dia: z.string().refine(isRealDay, "El día debe ser una fecha real YYYY-MM-DD").describe("Día recomendado YYYY-MM-DD, hoy o posterior"),
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora debe ser HH:MM (24 h)").describe("Hora recomendada HH:MM (24 h)"),
    motivo: z.string().trim().max(300, "El motivo es demasiado largo (máx. 300 letras)").optional().describe("Por qué ese día y esa hora"),
    imagen_svg: SvgInput.optional().describe("Dibujo de la imagen en SVG con viewBox (1200×627 apaisada o 1080×1350 vertical). Puede llevar fondo de color"),
    imagen_descripcion: z.string().trim().max(300, "La descripción de la imagen es demasiado larga (máx. 300 letras)").optional().describe("Texto alternativo de la imagen. Obligatorio si hay imagen_svg"),
  })
  .refine((post) => !post.imagen_svg || Boolean(post.imagen_descripcion), {
    message: "Describe la imagen (imagen_descripcion)",
    path: ["imagen_descripcion"],
  });

export type LinkedinPostInput = z.infer<typeof LinkedinPostInput>;

/** null si el día vale (hoy o posterior); si no, el motivo. Las fechas ISO se comparan como texto. */
export function postDayError(day: string, today: string): string | null {
  return day < today ? POST_DAY_PASSED : null;
}

/** «Mar 15 dic · 8:30» */
export function postWhenLabel(day: string, time: string): string {
  return `${capitalize(formatDay(day))} · ${formatTime(time).replace(/^0(?=\d:)/, "")}`;
}
