import "server-only";
import { z } from "zod";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import type { JobCompany } from "@/lib/types";
import { COMPANY_BATCH, COMPANY_MAX_CALLS, COMPANY_PAGES, COMPANY_QUERIES, CompanyEmailsInput } from "./companies-input";
import { DATA_STALE_DAYS, companyView, countByView, dataAgeDays, nextCompanies, type CompanyView } from "./companies-logic";
import { resumeUploadedAt } from "./offers";
import { buildSearchRequest, parsePlaces, type ParsedPlace } from "./places";

// Empresas cercanas (spec 018): búsqueda en Google Places (solo la lanza el usuario), lectura para la pantalla y para Claude, y
// el correo de cada empresa (lo escribe Claude por MCP). El estado (enviada, descartada) lo cambia solo el usuario.

export const NOT_FOUND = "Empresa no encontrada";
export const NO_KEY = "Falta la clave de Google Places (GOOGLE_PLACES_API_KEY)";

/** Entre una página y la siguiente de la misma búsqueda (Google pide un momento para que el `nextPageToken` esté listo). */
const PAGE_WAIT_MS = 400;
const CALL_TIMEOUT_MS = 15_000;
/** Largo máximo del texto de error de Google que se enseña. */
const MAX_ERROR = 240;

// ─── Google Places ──────────────────────────────────────────────────

/** El texto de Google sin la clave (si la repite) ni nada que se le parezca, y recortado. */
function scrub(message: string, apiKey: string): string {
  const clean = message.split(apiKey).join("***").replace(/AIza[\w-]{10,}/g, "***").replace(/\s+/g, " ").trim();
  return clean.slice(0, MAX_ERROR);
}

type Page = { places: ParsedPlace[]; nextPageToken: string | null };

/** Una llamada a Google: la página convertida o un `{ error }` corto y sin la clave. */
async function fetchPage(apiKey: string, query: string, pageToken?: string): Promise<Page | { error: string }> {
  const { url, init } = buildSearchRequest(apiKey, query, pageToken);
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return { error: timedOut ? "Google no ha respondido a tiempo. Inténtalo de nuevo en un rato" : "No se pudo conectar con Google. Revisa la conexión e inténtalo de nuevo" };
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok) {
    const detail = json && typeof json === "object" && "error" in json ? (json.error as { message?: unknown } | null)?.message : null;
    const message = typeof detail === "string" && detail.trim() ? scrub(detail, apiKey) : "";
    return { error: message ? `Google Places: ${message}` : `Google Places ha respondido con un error (${response.status})` };
  }
  if (json === null) return { error: "Google Places ha devuelto una respuesta que no se entiende" };
  return parsePlaces(json);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * «Buscar empresas»: lanza las búsquedas fijas en Google Places (hasta 3 páginas cada una, 18 llamadas como máximo), junta las
 * empresas por `place_id` y, solo si no hubo ningún error, las guarda. Las que ya estaban actualizan sus datos de Google y
 * `fetched_at` y conservan su estado, su fecha de envío y su correo; las nuevas entran como «pendiente».
 */
export async function searchCompanies(supabase: Db): Promise<{ error: string } | { nuevas: number; actualizadas: number; total: number }> {
  // La clave se lee ahora (no al importar) y solo viaja en la cabecera de la petición.
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) return { error: NO_KEY };

  const found = new Map<string, ParsedPlace>();
  let calls = 0;
  for (const query of COMPANY_QUERIES) {
    let token: string | null = null;
    for (let page = 0; page < COMPANY_PAGES && calls < COMPANY_MAX_CALLS; page++) {
      if (token) await wait(PAGE_WAIT_MS);
      calls += 1;
      const result: Page | { error: string } = await fetchPage(apiKey, query, token ?? undefined);
      if ("error" in result) return result; // nada se ha escrito todavía
      for (const place of result.places) if (!found.has(place.place_id)) found.set(place.place_id, place);
      token = result.nextPageToken;
      if (!token) break;
    }
  }
  if (!found.size) return { nuevas: 0, actualizadas: 0, total: 0 };

  const known = await knownPlaceIds(supabase);
  const fetchedAt = new Date().toISOString();
  // Columnas explícitas: nunca `status`, `sent_at` ni `email_*`, para no pisar lo que el usuario ya hizo.
  const rows = [...found.values()].map((place) => ({
    place_id: place.place_id,
    name: place.name,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    distance_km: place.distance_km,
    website: place.website,
    phone: place.phone,
    maps_url: place.maps_url,
    fetched_at: fetchedAt,
  }));
  const { error } = await supabase.from("job_companies").upsert(rows, { onConflict: "user_id,place_id" });
  if (error) return { error: error.message };

  const actualizadas = rows.filter((row) => known.has(row.place_id)).length;
  return { nuevas: rows.length - actualizadas, actualizadas, total: rows.length };
}

/** Todos los `place_id` del usuario, por páginas (una respuesta no pasa de 1000 filas). */
async function knownPlaceIds(supabase: Db): Promise<Set<string>> {
  const ids = new Set<string>();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const page = await supabase
      .from("job_companies")
      .select("place_id")
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1)
      .then(must<Array<{ place_id: string }>>);
    for (const row of page) ids.add(row.place_id);
    if (page.length < PAGE) return ids;
  }
}

// ─── Lecturas ───────────────────────────────────────────────────────

/** Lo que se lee de cada empresa para ordenarlas y enseñarlas (sin el texto del correo: puede ser largo). */
const LIST_COLUMNS = "id, name, address, distance_km, website, phone, maps_url, status, sent_at, email_to, email_subject, email_at, fetched_at";
type ListRow = Pick<
  JobCompany,
  "id" | "name" | "address" | "distance_km" | "website" | "phone" | "maps_url" | "status" | "sent_at" | "email_to" | "email_subject" | "email_at" | "fetched_at"
>;

/** Todas las filas de la lista del usuario, por páginas (una respuesta no pasa de 1000 filas). */
async function allCompanies(supabase: Db): Promise<ListRow[]> {
  const rows: ListRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const page = await supabase
      .from("job_companies")
      .select(LIST_COLUMNS)
      .order("distance_km")
      .order("id")
      .range(from, from + PAGE - 1)
      .then(must<ListRow[]>);
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** true si Claude ya ha preparado el correo de la empresa (se pone `email_at` al guardar asunto y mensaje). */
const hasEmail = (company: { email_at: string | null; email_subject: string | null }) => Boolean(company.email_at || company.email_subject);

/**
 * Pantalla Empresas: `ver` es el valor de `?ver=` (`siguientes`, por defecto, `enviadas` o `descartadas`). «Siguientes» trae las
 * 10 pendientes más cercanas con su correo entero; las otras listas no traen el texto del correo. Los contadores cuentan todas.
 */
export async function getCompaniesScreen(ver?: string) {
  const { supabase } = await requireUser();
  const today = todayISO();
  const [rows, uploadedAt] = await Promise.all([allCompanies(supabase), resumeUploadedAt(supabase)]);

  const view: CompanyView = companyView(ver);
  const counts = countByView(rows);
  const shown =
    view === "siguientes"
      ? nextCompanies(rows, COMPANY_BATCH)
      : rows
          .filter((row) => row.status === (view === "enviadas" ? "enviada" : "descartada"))
          // Las enviadas, de la más reciente a la más antigua; las descartadas, por distancia.
          .sort((a, b) => (view === "enviadas" ? (b.sent_at ?? "").localeCompare(a.sent_at ?? "") : a.distance_km - b.distance_km || a.name.localeCompare(b.name, "es")));

  // El texto del correo solo para las 10 que se enseñan enteras.
  const bodies = new Map<string, string | null>();
  if (view === "siguientes" && shown.length) {
    const found = await supabase
      .from("job_companies")
      .select("id, email_body")
      .in("id", shown.map((row) => row.id))
      .then(must<Array<{ id: string; email_body: string | null }>>);
    for (const row of found) bodies.set(row.id, row.email_body);
  }

  const lastFetched = rows.reduce<string | null>((latest, row) => (!latest || row.fetched_at > latest ? row.fetched_at : latest), null);
  const age = lastFetched ? dataAgeDays(lastFetched, today) : null;

  return {
    cvUploaded: uploadedAt !== null,
    ver: view,
    counts,
    total: rows.length,
    /** Las pendientes que no caben en las 10 de «Siguientes». */
    remaining: Math.max(0, counts.siguientes - COMPANY_BATCH),
    /** Cuándo se trajeron los datos de Google por última vez, cuántos días hace y si ya toca refrescarlos. */
    lastFetched,
    dataAgeDays: age,
    stale: age !== null && age >= DATA_STALE_DAYS,
    companies: shown.map((row) => ({
      id: row.id,
      name: row.name,
      distanceKm: row.distance_km,
      address: row.address,
      website: row.website,
      phone: row.phone,
      mapsUrl: row.maps_url,
      status: row.status,
      sentAt: row.sent_at,
      hasEmail: hasEmail(row),
      emailTo: row.email_to,
      emailSubject: row.email_subject,
      emailBody: bodies.get(row.id) ?? null,
    })),
  };
}

/**
 * ver_empresas: las 10 pendientes más cercanas (las enviadas y las descartadas no salen), sin el texto de su correo, y si hay CV.
 */
export async function listCompaniesForClaude() {
  const { supabase } = await requireUser();
  const [pending, uploadedAt] = await Promise.all([
    allCompanies(supabase).then((rows) => rows.filter((row) => row.status === "pendiente")),
    resumeUploadedAt(supabase),
  ]);
  const next = nextCompanies(pending, COMPANY_BATCH);
  return {
    cv_subido: uploadedAt !== null,
    quedan_despues: pending.length - next.length,
    empresas: next.map((row) => ({
      id: row.id,
      nombre: row.name,
      direccion: row.address,
      distancia_km: row.distance_km,
      web: row.website,
      telefono: row.phone,
      tiene_correo: hasEmail(row),
      para: row.email_to,
    })),
  };
}

// ─── guardar_correos_empresas ───────────────────────────────────────

/** Mensaje del primer fallo de la validación, con la posición del correo («Correo 2: …») si es de uno de la lista. */
function firstMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  const [root, index] = issue.path;
  return root === "correos" && typeof index === "number" ? `Correo ${index + 1}: ${issue.message}` : issue.message;
}

/** Un `para` nulo o vacío de Claude es lo mismo que no mandarlo (el asunto y el mensaje vacíos sí se rechazan, con su mensaje). */
const withoutEmptyPara = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([key, v]) => key !== "para" || (v !== null && v !== ""))) : value;

/**
 * guardar_correos_empresas: valida todo antes de guardar (si un correo no vale, no guarda ninguno), exige que todas las empresas
 * sean del usuario y sustituye el correo anterior de cada una (la dirección, solo si llega). No cambia el estado ni borra nada.
 */
export async function saveCompanyEmails(input: unknown): Promise<{ error: string } | { ok: true; guardados: number }> {
  const raw = input && typeof input === "object" && "correos" in input && Array.isArray(input.correos) ? { correos: input.correos.map(withoutEmptyPara) } : input;
  const parsed = CompanyEmailsInput.safeParse(raw);
  if (!parsed.success) return { error: firstMessage(parsed.error) };
  const { correos } = parsed.data;

  const { supabase } = await requireUser();
  const ids = correos.map((correo) => correo.id);
  const owned = await supabase.from("job_companies").select("id").in("id", ids).then(must<Array<{ id: string }>>);
  if (owned.length !== new Set(ids.map((id) => id.toLowerCase())).size) return { error: NOT_FOUND };

  const emailAt = new Date().toISOString();
  const results = await Promise.all(
    correos.map(({ id, asunto, mensaje, para }) =>
      supabase
        .from("job_companies")
        .update({ email_subject: asunto, email_body: mensaje, email_at: emailAt, ...(para ? { email_to: para } : {}) })
        .eq("id", id)
        .select("id"),
    ),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) return { error: failed.error.message };
  if (results.some((result) => !result.data?.length)) return { error: NOT_FOUND };
  return { ok: true, guardados: correos.length };
}
