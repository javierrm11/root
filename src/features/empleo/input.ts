// Empleo (spec 016 y 017): lo que se acepta al guardar ofertas (solo de los últimos 7 días, con su correo),
// valoraciones, CV adaptados en texto y correos, y cómo se reconoce una oferta repetida. Puro (sin servidor):
// lo usan la app y el MCP.
import { z } from "zod";
import { GAP_SEVERITY, JOB_SOURCES, JOB_VERDICTS, keysOf } from "@/lib/constants";
import { addDays, todayISO } from "@/lib/dates";
import { OFFER_WINDOW_DAYS } from "./logic";

// La constante vive en logic.ts (puro, también lo usan los componentes) y se reexporta aquí.
export { OFFER_WINDOW_DAYS };

/** Máximo de ofertas por usuario (las visibles: ver `isVisible`) y por llamada a `guardar_ofertas`. */
export const MAX_OFFERS = 500;
export const MAX_OFFERS_PER_CALL = 30;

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

/** Un correo con forma de dirección (algo@dominio.tld): no valida que exista, solo que no sea cualquier texto. */
const isEmail = (value: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);

/** La dirección a la que se manda el CV (hasta 200). Una cadena vacía es lo mismo que no tenerla. */
export const emailAddress = z
  .string()
  .trim()
  .max(200, "La dirección es demasiado larga (máx. 200 letras)")
  .refine((value) => value === "" || isEmail(value), "La dirección no parece un correo (algo@empresa.com)");

/** Día de publicación: fecha real, no futura y de hace 7 días como máximo (hora de Madrid). */
const publicationDay = z.string().superRefine((value, ctx) => {
  if (!isRealDay(value)) {
    ctx.addIssue({ code: "custom", message: "La fecha de publicación debe ser una fecha real YYYY-MM-DD" });
    return;
  }
  const today = todayISO();
  if (value > today) ctx.addIssue({ code: "custom", message: "La fecha de publicación no puede ser futura" });
  else if (value < addDays(today, -OFFER_WINDOW_DAYS)) ctx.addIssue({ code: "custom", message: "La oferta es de hace más de 7 días: solo se guardan las de los últimos 7" });
});

const JobOfferFields = z.object({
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
  publicada: publicationDay.optional().describe("Día en que se publicó, YYYY-MM-DD: de hace 7 días como máximo hasta hoy. Obligatoria salvo con fuente telefono"),
  para: emailAddress.optional().describe("Dirección de correo de la empresa o del reclutador a la que mandar el CV"),
  asunto: text(200, "El asunto").optional().describe("Asunto del correo para enviar el CV (máx. 200 letras)"),
  mensaje: text(3000, "El mensaje").optional().describe("Texto del correo para enviar el CV, con saludo, por qué encajas y el cierre (máx. 3 000 letras)"),
});

/** La fecha de publicación es obligatoria menos en «telefono» (una llamada que se prepara no tiene fecha de publicación). */
export const JobOfferInput = JobOfferFields.superRefine((offer, ctx) => {
  if (offer.publicada === undefined && offer.fuente !== "telefono") {
    ctx.addIssue({
      code: "custom",
      path: ["publicada"],
      message: "Indica la fecha de publicación (YYYY-MM-DD): solo se guardan las ofertas de los últimos 7 días",
    });
  }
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

// ─── CV adaptado en texto y correo de la oferta (spec 017) ──────────

const offerId = z.string().uuid("La id de la oferta no es válida").describe("Id de la oferta (la da ver_ofertas)");

/** guardar_cv_adaptado: el CV adaptado en texto Markdown (el PDF lo crea Claude en el chat) y una carta opcional. */
export const AdaptedCvInput = z.object({
  id: offerId,
  cv: z
    .string("El CV debe ser un texto en Markdown")
    .trim()
    .min(1, "El CV está vacío")
    .max(20_000, "El CV es demasiado largo (máx. 20 000 letras)")
    .describe("El CV adaptado en texto Markdown: secciones con ##, viñetas con -. Solo datos del CV real"),
  carta: text(3000, "La carta").optional().describe("Carta de presentación corta (máx. 3 000 letras); sin carta se conserva la que hay"),
});

export type AdaptedCvInput = z.infer<typeof AdaptedCvInput>;

/** guardar_correo_oferta: asunto y mensaje obligatorios; la dirección es opcional (vacía = sin dirección). */
export const OfferEmailInput = z.object({
  id: offerId,
  asunto: z.string().trim().min(1, "El asunto está vacío").max(200, "El asunto es demasiado largo (máx. 200 letras)").describe("Asunto del correo para enviar el CV"),
  mensaje: z
    .string()
    .trim()
    .min(1, "El mensaje está vacío")
    .max(3000, "El mensaje es demasiado largo (máx. 3 000 letras)")
    .describe("Texto del correo: saludo, por qué encajas y el cierre, con una línea que diga que va el CV adjunto"),
  para: emailAddress.nullish().describe("Dirección de correo de la empresa o del reclutador"),
});

export type OfferEmailInput = z.infer<typeof OfferEmailInput>;
