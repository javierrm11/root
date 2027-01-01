// Publicaciones de LinkedIn (spec 015): lo que se acepta al guardar un post, cómo se normaliza el texto,
// qué días valen y cómo se enseña el momento de publicarlo. Puro (sin servidor).
import { z } from "zod";
import { capitalize, formatDay, formatTime } from "@/lib/dates";
import { LinkedinImageInput } from "./linkedin-image-input";

/** De qué escribe el dueño en LinkedIn (decidido el 1 ene 2027). Claude lo lee en ver_posts_linkedin antes de escribir. */
export const LINKEDIN_TOPICS = {
  enfoque: "IA y programación, contado por alguien que construye cosas: qué ha hecho, qué ha decidido y qué ha aprendido.",
  para_quien: "Gente que programa o empieza, y empresas que buscan a alguien que sepa usar la IA para construir.",
  escribe_de: [
    "herramientas y agentes de IA para programar: qué hacen bien, dónde fallan y cómo usarlos",
    "sus proyectos (root, CitasWassap): una decisión, un fallo o una función, con el detalle técnico justo",
    "programación: desarrollo web, bases de datos, tests, automatizar, buenas prácticas",
    "novedades de IA comprobadas en su fuente, con una opinión propia",
    "empezar y buscar trabajo en este sector",
  ],
  evita: [
    "ejercicios, fórmulas, notas o exámenes de la carrera: Estadística, Física, jamovi",
    "su plan de estudio o cómo estudia una asignatura",
    "convertir una conversación de estudio en un post: solo si la idea principal es de IA o programación y se entiende sin saber la asignatura",
  ],
  carrera: "Ser estudiante de Ingeniería Informática puede salir como contexto en una frase, no como tema. Sin #IngenieríaInformática ni #Estadística por costumbre: hashtags de IA y programación.",
} as const;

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
export function isRealDay(value: string) {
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

/** Un cliente con la definición vieja de la herramienta manda la imagen como texto JSON: se lee y se valida igual. */
function parseImage(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/** Lo que un post nuevo necesita; al editar con `id` solo hace falta lo que cambia. */
const REQUIRED = { titulo: "Ponle un título al post", texto: "Escribe el texto del post", dia: "Elige el día", hora: "Elige la hora" } as const;

export const LinkedinPostInput = z
  .object({
    id: z.string().uuid().optional().describe("Con id edita ese post; sin id crea uno nuevo"),
    titulo: z.string().trim().min(1, "Ponle un título al post").max(120, "El título es demasiado largo (máx. 120 letras)").optional().describe("Para reconocerlo en la lista (no es parte del post)"),
    texto: PostText.optional().describe("El post completo y listo para pegar en LinkedIn, con una línea en blanco entre párrafos (máx. 3 000 letras)"),
    dia: z.string().refine(isRealDay, "El día debe ser una fecha real YYYY-MM-DD").optional().describe("Día recomendado YYYY-MM-DD, hoy o posterior"),
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora debe ser HH:MM (24 h)").optional().describe("Hora recomendada HH:MM (24 h)"),
    motivo: z.string().trim().max(300, "El motivo es demasiado largo (máx. 300 letras)").optional().describe("Por qué ese día y esa hora"),
    imagen: z.preprocess(parseImage, LinkedinImageInput.optional()).optional().describe("La imagen del post: uno de los cinco diseños, con su contenido. Los colores y la firma los pone root"),
    imagen_descripcion: z.string().trim().max(300, "La descripción de la imagen es demasiado larga (máx. 300 letras)").optional().describe("Texto alternativo de la imagen. Obligatorio si hay imagen"),
  })
  .superRefine((post, ctx) => {
    if (!post.id) {
      for (const [field, message] of Object.entries(REQUIRED)) {
        if (post[field as keyof typeof REQUIRED] === undefined) ctx.addIssue({ code: "custom", message, path: [field] });
      }
    }
    if (post.imagen && !post.imagen_descripcion) {
      ctx.addIssue({ code: "custom", message: "Describe la imagen (imagen_descripcion)", path: ["imagen_descripcion"] });
    }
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
