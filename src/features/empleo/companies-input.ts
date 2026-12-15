// Empresas cercanas (spec 018): el punto de partida de la búsqueda, las búsquedas fijas, la distancia en línea recta y lo que
// se acepta al guardar el correo de cada empresa. Puro (sin servidor): lo usan la app, el MCP y los tests.
import { z } from "zod";
import { emailAddress } from "./input";

/** Villafranca de Córdoba: de aquí se mide la distancia. Coordenadas aproximadas (error de ~1 km, que no afecta al orden). */
export const COMPANY_HOME = { name: "Villafranca de Córdoba", lat: 37.96, lng: -4.55 } as const;

/** Más lejos que esto se descarta: el círculo de Google es solo una preferencia y puede traer resultados lejanos. */
export const COMPANY_MAX_KM = 80;
/** Radio del `locationBias` de Google, en metros. */
export const COMPANY_BIAS_M = 50_000;
/** Resultados por página (el máximo de Text Search) y páginas por búsqueda. */
export const COMPANY_PAGE_SIZE = 20;
export const COMPANY_PAGES = 3;

/** Las búsquedas fijas (tecnología y digitales), en español. */
export const COMPANY_QUERIES = [
  "desarrollo de software",
  "informática",
  "marketing digital",
  "diseño y desarrollo web",
  "consultoría tecnológica",
  "ingeniería informática",
] as const;

/** Máximo de llamadas a Google por pulsación de «Buscar empresas». */
export const COMPANY_MAX_CALLS = COMPANY_QUERIES.length * COMPANY_PAGES;

/** Cuántas empresas se enseñan (y ve Claude) de una vez, y cuántos correos caben en una llamada. */
export const COMPANY_BATCH = 10;

type Point = { lat: number; lng: number };

const EARTH_KM = 6371;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Distancia en línea recta entre dos puntos (fórmula de Haversine), en km con 1 decimal. */
export function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km * 10) / 10;
}

// ─── El correo de cada empresa ──────────────────────────────────────

/** El correo de una empresa: asunto y mensaje obligatorios; la dirección es opcional (vacía = sin dirección). Mismos límites que `job_offers`. */
export const CompanyEmailInput = z.object({
  id: z.string().uuid("La id de la empresa no es válida").describe("Id de la empresa (la da ver_empresas)"),
  asunto: z.string().trim().min(1, "El asunto está vacío").max(200, "El asunto es demasiado largo (máx. 200 letras)").describe("Asunto del correo para enviar el CV"),
  mensaje: z
    .string()
    .trim()
    .min(1, "El mensaje está vacío")
    .max(3000, "El mensaje es demasiado largo (máx. 3 000 letras)")
    .describe("Texto del correo: saludo, por qué encajas con lo que hace esa empresa y el cierre, con una línea que diga que va el CV adjunto"),
  para: emailAddress.nullish().describe("Dirección de correo de contacto de la empresa, de su web. Vacía si no la encuentras"),
});

export type CompanyEmailInput = z.infer<typeof CompanyEmailInput>;

/** guardar_correos_empresas: de 1 a 10 correos, cada empresa una sola vez. */
export const CompanyEmailsInput = z.object({
  correos: z
    .array(CompanyEmailInput)
    .min(1, "Manda al menos un correo")
    .max(COMPANY_BATCH, `Demasiados correos de una vez (máx. ${COMPANY_BATCH})`)
    .superRefine((emails, ctx) => {
      const seen = new Set<string>();
      emails.forEach((email, index) => {
        const id = email.id.toLowerCase();
        if (seen.has(id)) ctx.addIssue({ code: "custom", path: [index, "id"], message: "La misma empresa está repetida: manda un solo correo por empresa" });
        seen.add(id);
      });
    }),
});

export type CompanyEmailsInput = z.infer<typeof CompanyEmailsInput>;
