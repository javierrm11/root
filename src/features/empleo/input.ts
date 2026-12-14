// Empleo (spec 016): lo que se acepta al guardar ofertas, valoraciones y CV adaptados, y cómo se reconoce una
// oferta repetida. Puro (sin servidor): lo usan la app, el MCP y el generador del PDF.
import { z } from "zod";
import { GAP_SEVERITY, JOB_SOURCES, JOB_VERDICTS, keysOf } from "@/lib/constants";
import { todayISO } from "@/lib/dates";

/** Carpeta de los CV adaptados dentro de la del usuario en Storage: {user_id}/ofertas/. */
export const OFFERS_FOLDER = "ofertas";

/** Máximo de ofertas por usuario y por llamada a `guardar_ofertas`. */
export const MAX_OFFERS = 500;
export const MAX_OFFERS_PER_CALL = 30;

/** Tope de letras de todo el CV adaptado (para que el PDF siga siendo un CV). */
export const MAX_CV_LETTERS = 30_000;

/** YYYY-MM-DD y que la fecha exista (no vale 2026-02-30). */
function isRealDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Solo http y https: nada de `javascript:`, `data:`, `ftp:` ni rutas sin esquema. */
function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

// ─── Ofertas ────────────────────────────────────────────────────────

/** Un texto recortado de 0 a `max` letras (los opcionales de una oferta; los límites coinciden con los `check` de `job_offers`). */
const text = (max: number, label: string) => z.string().trim().max(max, `${label} es demasiado largo (máx. ${max} letras)`);

export const JobOfferInput = z.object({
  titulo: z.string().trim().min(1, "Ponle un título a la oferta").max(160, "El título es demasiado largo (máx. 160 letras)").describe("Puesto tal como lo anuncia la oferta"),
  empresa: z.string().trim().min(1, "Indica la empresa").max(120, "La empresa es demasiado larga (máx. 120 letras)"),
  fuente: z.enum(keysOf(JOB_SOURCES), "La fuente debe ser linkedin, infojobs, indeed, otro, correo o telefono").describe("De dónde sale: linkedin, infojobs, indeed, otro (otro portal), correo o telefono"),
  url: z
    .string()
    .trim()
    .max(2000, "El enlace es demasiado largo (máx. 2 000 letras)")
    .refine(isHttpUrl, "El enlace debe empezar por http:// o https://")
    .optional()
    .describe("Enlace de la oferta (http o https)"),
  ubicacion: text(160, "La ubicación").optional().describe("Ciudad y modalidad: «Madrid · híbrido»"),
  salario: text(120, "El salario").optional(),
  descripcion: text(8000, "La descripción").optional().describe("Funciones, requisitos y condiciones copiados o resumidos con fidelidad (máx. 8 000 letras)"),
  contacto: text(200, "El contacto").optional().describe("Nombre de la persona y cómo localizarla (dato profesional)"),
  publicada: z
    .string()
    .refine(isRealDay, "La fecha de publicación debe ser una fecha real YYYY-MM-DD")
    .refine((day) => day <= todayISO(), "La fecha de publicación no puede ser futura")
    .optional()
    .describe("Día en que se publicó, YYYY-MM-DD, hoy o anterior"),
});

export type JobOfferInput = z.infer<typeof JobOfferInput>;

export const JobOffersInput = z.object({
  ofertas: z
    .array(JobOfferInput)
    .min(1, "Manda al menos una oferta")
    .max(MAX_OFFERS_PER_CALL, `Demasiadas ofertas de una vez (máx. ${MAX_OFFERS_PER_CALL})`),
});

export type JobOffersInput = z.infer<typeof JobOffersInput>;

// ─── Clave de oferta ────────────────────────────────────────────────

/** Parámetros de rastreo (minúsculas) que no identifican la oferta. `utm_*` se quita aparte. */
const TRACKING_PARAMS = new Set([
  "trk",
  "trkemail",
  "trackingid",
  "refid",
  "lipi",
  "midtoken",
  "midsig",
  "ebp",
  "otptoken",
  "originalsubdomain",
  "fbclid",
  "gclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "_hsenc",
  "_hsmi",
]);

const isTracking = (key: string) => {
  const lower = key.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_PARAMS.has(lower);
};

/**
 * La URL sin parámetros de rastreo ni «#», sin usuario ni contraseña, con el dominio en minúsculas, sin barra final
 * y con los parámetros que quedan (el id de la oferta, p. ej. `currentJobId`) en orden. Idempotente.
 * Si no es una URL válida, devuelve el texto recortado.
 */
export function normalizeUrl(value: string): string {
  const raw = value.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  const params = [...url.searchParams.entries()].filter(([key]) => !isTracking(key));
  params.sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0));
  const search = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : "";
  return `${url.protocol}//${url.host}${path}${search}`;
}

/** Minúsculas, sin tildes y con los espacios juntos: «  Técnico  DE sistemas » → «tecnico de sistemas». */
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Clave para no repetir ofertas: la URL normalizada o, sin ella, empresa + título + fuente sin tildes ni espacios de más. */
export function offerKey(offer: { titulo: string; empresa: string; fuente: string; url?: string | null }): string {
  const url = offer.url?.trim();
  if (url) return `url:${normalizeUrl(url)}`;
  return `${fold(offer.empresa)}|${fold(offer.titulo)}|${offer.fuente}`;
}

// ─── Valoración de encaje ───────────────────────────────────────────

const sentence = z.string().trim().min(1, "Hay una frase vacía").max(200, "Una frase es demasiado larga (máx. 200 letras)");

export const MatchInput = z.object({
  id: z.string().uuid("La id de la oferta no es válida").describe("Id de la oferta (la da ver_ofertas)"),
  encaje: z.number("El encaje debe ser un número").int("El encaje debe ser un entero").min(0, "El encaje va de 0 a 100").max(100, "El encaje va de 0 a 100").describe("Estimación de encaje del CV con la oferta, de 0 a 100. No es la probabilidad de que te contraten"),
  veredicto: z.enum(keysOf(JOB_VERDICTS), "El veredicto debe ser aplicar, adaptar o descartar").describe("aplicar, adaptar (aplicar adaptando el CV) o descartar"),
  resumen: z.string().trim().min(1, "Escribe el resumen de la valoración").max(600, "El resumen es demasiado largo (máx. 600 letras)"),
  cuadra: z.array(sentence).max(10, "Demasiados puntos en «cuadra» (máx. 10)").describe("Lo que sí encaja del CV con la oferta"),
  falta: z
    .array(
      z.object({
        texto: sentence,
        gravedad: z.enum(keysOf(GAP_SEVERITY), "La gravedad debe ser bloquea, pesa o menor").describe("bloquea: sin eso no pasa el filtro; pesa: resta mucho; menor: se puede compensar"),
      }),
    )
    .max(10, "Demasiados puntos en «falta» (máx. 10)")
    .describe("Lo que a su CV le falta frente a la oferta"),
  no_cuadra: z.array(sentence).max(10, "Demasiados puntos en «no_cuadra» (máx. 10)").describe("Condiciones que no encajan con él: sueldo, ciudad, modalidad, nivel, idioma…"),
  consejo: z.string().trim().max(600, "El consejo es demasiado largo (máx. 600 letras)").optional().describe("Qué hacer: aprender algo, matizar el CV, descartar"),
});

export type MatchInput = z.infer<typeof MatchInput>;

// ─── CV adaptado ────────────────────────────────────────────────────

const line = (max: number, label: string) => z.string().trim().min(1, `${label} no puede estar vacío`).max(max, `${label} es demasiado largo (máx. ${max} letras)`);

const Job = z.object({
  puesto: line(160, "El puesto"),
  empresa: line(120, "La empresa"),
  periodo: text(60, "El periodo").describe("«2022 - 2024», «2023 - actualidad»…"),
  puntos: z.array(line(300, "Un punto de la experiencia")).max(8, "Demasiados puntos en un empleo (máx. 8)"),
});

const Project = z.object({
  nombre: line(160, "El nombre del proyecto"),
  descripcion: line(400, "La descripción del proyecto"),
  tecnologias: z.array(line(60, "Una tecnología")).max(12, "Demasiadas tecnologías en un proyecto (máx. 12)"),
});

const Study = z.object({
  titulo: line(160, "El título de la formación"),
  centro: text(160, "El centro"),
  periodo: text(60, "El periodo"),
});

const SkillGroup = z.object({
  grupo: line(80, "El grupo de habilidades"),
  items: z.array(line(60, "Una habilidad")).max(20, "Demasiadas habilidades en un grupo (máx. 20)"),
});

/** Todas las letras de un valor anidado (para el tope total del CV). */
function letters(value: unknown): number {
  if (typeof value === "string") return value.length;
  if (Array.isArray(value)) return value.reduce((total: number, item) => total + letters(item), 0);
  if (value && typeof value === "object") return Object.values(value).reduce((total: number, item) => total + letters(item), 0);
  return 0;
}

export const CvInput = z
  .object({
    nombre: line(120, "El nombre"),
    titular: text(160, "El titular").optional().describe("La línea bajo el nombre: «Desarrollador web full stack»"),
    contacto: z.array(line(120, "Una línea de contacto")).max(6, "Demasiadas líneas de contacto (máx. 6)").describe("Correo, teléfono, ciudad, enlaces"),
    resumen: text(800, "El resumen").optional(),
    experiencia: z.array(Job).max(10, "Demasiados empleos (máx. 10)").optional(),
    proyectos: z.array(Project).max(8, "Demasiados proyectos (máx. 8)").optional(),
    formacion: z.array(Study).max(8, "Demasiadas formaciones (máx. 8)").optional(),
    habilidades: z.array(SkillGroup).max(8, "Demasiados grupos de habilidades (máx. 8)").optional(),
    idiomas: z.array(line(60, "Un idioma")).max(6, "Demasiados idiomas (máx. 6)").optional(),
  })
  .refine((cv) => Boolean(cv.experiencia?.length || cv.proyectos?.length || cv.formacion?.length), {
    message: "Incluye al menos experiencia, proyectos o formación",
    path: ["experiencia"],
  })
  .refine((cv) => letters(cv) <= MAX_CV_LETTERS, {
    message: "El CV es demasiado largo (máx. 30 000 letras en total)",
  });

export type CvInput = z.infer<typeof CvInput>;

// ─── Spec 017: ventana de 7 días, CV adaptado en texto y correo de la oferta ───
// STUB del tester (spec 017): T1 los sustituye por la implementación real (zod) y T2 quita `CvInput`.

/** Días hacia atrás (y hoy) en los que una oferta es visible y se puede guardar. */
export const OFFER_WINDOW_DAYS = 7;

export type AdaptedCvInput = { id: string; cv: string; carta?: string };
// STUB del tester (spec 017): esquema de `guardar_cv_adaptado` (id uuid, cv de 1 a 20 000 letras, carta hasta 3 000).
export const AdaptedCvInput = {
  safeParse: (): never => {
    throw new Error("no implementado: AdaptedCvInput (spec 017)");
  },
} as unknown as z.ZodType<AdaptedCvInput>;

export type OfferEmailInput = { id: string; asunto: string; mensaje: string; para?: string };
// STUB del tester (spec 017): esquema de `guardar_correo_oferta` (id uuid, asunto hasta 200, mensaje hasta 3 000, para opcional).
export const OfferEmailInput = {
  safeParse: (): never => {
    throw new Error("no implementado: OfferEmailInput (spec 017)");
  },
} as unknown as z.ZodType<OfferEmailInput>;
