import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NO_RESUME } from "@/features/curriculum/input";
import { JOB_SOURCES, JOB_STATUS, keysOf, type JobSource, type JobStatus } from "@/lib/constants";
import { addDays, todayISO } from "@/lib/dates";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { JobOffer } from "@/lib/types";
import { AdaptedCvInput, JobOffersInput, MAX_OFFERS, MatchInput, OfferEmailInput, offerKey, type JobOfferInput } from "./input";
import { OFFER_WINDOW_DAYS, ageLabel, blockerCount, filterByAge, isMatchStale, isVisible, offerDay, sortOffers, type AgeFilter, type OfferOrder } from "./logic";

// Ofertas de empleo (spec 016 y 017): guardado y lectura. Las guarda Claude por MCP (y el usuario a mano, con `addOffer`).
// Solo se ven las de los últimos 7 días y las «aplicadas» (`isVisible`): lo demás no se borra, solo deja de verse y de contar.
// El CV adaptado es solo texto (`cv_text`): no se guarda ningún PDF en Storage.

export const NOT_FOUND = "Oferta no encontrada";
export const OFFERS_FULL = `Ya tienes ${MAX_OFFERS} ofertas visibles, que es el máximo: borra o descarta algunas desde la pestaña Ofertas antes de guardar más`;

/** Las que ve Claude sin pedir una en concreto: las más recientes. */
const LIST_FOR_CLAUDE = 200;

/** El guion de la llamada (Markdown): el límite coincide con el `check` de `job_offers`. */
export const CallScriptInput = z.string().trim().min(1, "El guion está vacío").max(12_000, "El guion es demasiado largo (máx. 12 000 letras)");

/**
 * Filtro de PostgREST con un poco más que lo visible (las «aplicadas» y lo que tenga fecha o se guardara hace poco): así las lecturas
 * no traen las ofertas ocultas, que se acumulan, ni chocan con el máximo de filas de una respuesta. `isVisible` afina después.
 */
const visibleOr = (today: string) => {
  const from = addDays(today, -OFFER_WINDOW_DAYS);
  // created_at es un instante (UTC) y el día de la oferta es el de Madrid: un día de margen.
  return `status.eq.aplicada,posted_on.gte.${from},created_at.gte.${addDays(from, -1)}`;
};

/** Todas las `dedupe_key` del usuario, por páginas (una respuesta no pasa de 1000 filas). */
async function allDedupeKeys(supabase: Db): Promise<Set<string>> {
  const keys = new Set<string>();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const page = await supabase
      .from("job_offers")
      .select("dedupe_key")
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1)
      .then(must<Array<{ dedupe_key: string }>>);
    for (const row of page) keys.add(row.dedupe_key);
    if (page.length < PAGE) return keys;
  }
}

/** true si la oferta ya tiene correo para enviar el CV (se pone `email_at` al guardar asunto o mensaje). */
const hasEmail = (offer: { email_at: string | null; email_subject: string | null }) => Boolean(offer.email_at || offer.email_subject);

type Saved = { id: string; titulo: string; empresa: string };
type Skipped = { titulo: string; empresa: string };

/** Mensaje de la primera falla de la validación, con la posición de la oferta («Oferta 2: …») si es de una de la lista. */
function firstMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  const [root, index] = issue.path;
  return root === "ofertas" && typeof index === "number" ? `Oferta ${index + 1}: ${issue.message}` : issue.message;
}

/** Un `null` o una cadena vacía de Claude en un campo opcional es lo mismo que no mandarlo. */
const withoutNulls = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== ""))
    : value;

/**
 * Inserta las ofertas que aún no estén (por `dedupe_key`, también dentro del propio lote, y también las ocultas) y devuelve las
 * guardadas y las omitidas. Respeta el tope por usuario, que cuenta solo las visibles (las de 7 días y las aplicadas): si las
 * nuevas no caben, no guarda ninguna. Lo usan Claude y el formulario de «Añadir una oferta».
 */
export async function insertOffers(supabase: Db, offers: JobOfferInput[]): Promise<{ error: string } | { guardadas: Saved[]; omitidas: Skipped[] }> {
  const today = todayISO();
  const [known, visible] = await Promise.all([
    allDedupeKeys(supabase),
    supabase
      .from("job_offers")
      .select("posted_on, created_at, status")
      .or(visibleOr(today))
      .then(must<Array<Pick<JobOffer, "posted_on" | "created_at" | "status">>>),
  ]);
  const stored = visible.filter((r) => isVisible(r, today)).length;

  const fresh: Array<{ offer: JobOfferInput; key: string }> = [];
  const omitidas: Skipped[] = [];
  for (const offer of offers) {
    const key = offerKey(offer);
    if (known.has(key)) {
      omitidas.push({ titulo: offer.titulo, empresa: offer.empresa });
      continue;
    }
    known.add(key);
    fresh.push({ offer, key });
  }
  if (!fresh.length) return { guardadas: [], omitidas };
  if (stored + fresh.length > MAX_OFFERS) return { error: OFFERS_FULL };

  const savedAt = new Date().toISOString();
  const rows = fresh.map(({ offer, key }) => ({
    id: randomUUID(),
    title: offer.titulo,
    company: offer.empresa,
    source: offer.fuente,
    dedupe_key: key,
    // Los opcionales llegan como «» si el formulario los deja vacíos: a la base va null.
    url: offer.url || null,
    location: offer.ubicacion || null,
    salary: offer.salario || null,
    description: offer.descripcion || null,
    contact: offer.contacto || null,
    // Las de teléfono no tienen fecha de publicación: cuenta el día en que se guardan.
    posted_on: offer.publicada || null,
    email_to: offer.para || null,
    email_subject: offer.asunto || null,
    email_body: offer.mensaje || null,
    email_at: offer.asunto || offer.mensaje ? savedAt : null,
  }));
  const { error } = await supabase.from("job_offers").insert(rows);
  if (error) return { error: error.message };
  return { guardadas: rows.map((r) => ({ id: r.id, titulo: r.title, empresa: r.company })), omitidas };
}

/** guardar_ofertas: valida todo antes de guardar (si una no vale, no guarda ninguna) y no repite las que ya había. */
export async function saveOffers(input: unknown): Promise<{ error: string } | { guardadas: Saved[]; omitidas: Skipped[] }> {
  const raw = input && typeof input === "object" && "ofertas" in input && Array.isArray(input.ofertas) ? { ofertas: input.ofertas.map(withoutNulls) } : input;
  const parsed = JobOffersInput.safeParse(raw);
  if (!parsed.success) return { error: firstMessage(parsed.error) };
  const { supabase } = await requireUser();
  return insertOffers(supabase, parsed.data.ofertas);
}

/** El día de subida del CV con el que se valora (null si no hay CV). */
export const resumeUploadedAt = (supabase: Db) =>
  supabase
    .from("resumes")
    .select("uploaded_at")
    .maybeSingle()
    .then(must<{ uploaded_at: string } | null>)
    .then((resume) => resume?.uploaded_at ?? null);

/** guardar_valoracion_oferta: sustituye la valoración y apunta con qué CV se hizo. Sin CV no se valora. */
export async function saveMatch(input: unknown): Promise<{ error: string } | { ok: true }> {
  const parsed = MatchInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, encaje, veredicto, resumen, cuadra, falta, no_cuadra, consejo } = parsed.data;

  const { supabase } = await requireUser();
  const offer = await supabase.from("job_offers").select("id").eq("id", id).maybeSingle().then(must<{ id: string } | null>);
  if (!offer) return { error: NOT_FOUND };
  const uploadedAt = await resumeUploadedAt(supabase);
  if (!uploadedAt) return { error: NO_RESUME };

  const written = await supabase
    .from("job_offers")
    .update({
      match_score: encaje,
      match_verdict: veredicto,
      match_summary: resumen,
      match_fits: cuadra,
      match_gaps: falta,
      match_mismatch: no_cuadra,
      match_advice: consejo || null,
      rated_at: new Date().toISOString(),
      rated_resume_at: uploadedAt,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (written.error) return { error: written.error.message };
  return written.data ? { ok: true } : { error: NOT_FOUND };
}

/**
 * guardar_cv_adaptado: guarda el CV adaptado en texto (Markdown) y la fecha, sustituyendo al anterior. Sin carta, se conserva
 * la que hay. No crea ningún archivo: el PDF lo crea Claude en el chat.
 */
export async function saveAdaptedCv(id: string, cv: unknown, carta?: string): Promise<{ error: string } | { ok: true; title: string }> {
  const parsed = AdaptedCvInput.safeParse({ id, cv, carta });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const letter = parsed.data.carta || null;

  const { supabase } = await requireUser();
  const written = await supabase
    .from("job_offers")
    .update({ cv_text: parsed.data.cv, cv_at: new Date().toISOString(), ...(letter ? { cv_letter: letter } : {}) })
    .eq("id", id)
    .select("id, title")
    .maybeSingle();
  if (written.error) return { error: written.error.message };
  return written.data ? { ok: true, title: written.data.title } : { error: NOT_FOUND };
}

/**
 * guardar_correo_oferta: guarda o sustituye el correo para enviar el CV (asunto y mensaje; la dirección solo si llega).
 * Sirve para cualquier fuente.
 */
export async function saveOfferEmail(input: unknown): Promise<{ error: string } | { ok: true; title: string }> {
  const parsed = OfferEmailInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, asunto, mensaje, para } = parsed.data;

  const { supabase } = await requireUser();
  const written = await supabase
    .from("job_offers")
    .update({ email_subject: asunto, email_body: mensaje, email_at: new Date().toISOString(), ...(para ? { email_to: para } : {}) })
    .eq("id", id)
    .select("id, title")
    .maybeSingle();
  if (written.error) return { error: written.error.message };
  return written.data ? { ok: true, title: written.data.title } : { error: NOT_FOUND };
}

/** guardar_guion_llamada: sustituye el guion de la llamada. */
export async function saveCallScript(id: string, guion: unknown): Promise<{ error: string } | { ok: true; title: string }> {
  const parsed = CallScriptInput.safeParse(guion);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase } = await requireUser();
  const written = await supabase
    .from("job_offers")
    .update({ call_script: parsed.data, call_script_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, title")
    .maybeSingle();
  if (written.error) return { error: written.error.message };
  return written.data ? { ok: true, title: written.data.title } : { error: NOT_FOUND };
}

// ─── Lecturas ───────────────────────────────────────────────────────

const LIST_COLUMNS = "id, title, company, source, status, url, match_score, rated_resume_at, cv_text, call_script_at, posted_on, email_subject, email_at, created_at";
type ListRow = Pick<
  JobOffer,
  | "id"
  | "title"
  | "company"
  | "source"
  | "status"
  | "url"
  | "match_score"
  | "rated_resume_at"
  | "cv_text"
  | "call_script_at"
  | "posted_on"
  | "email_subject"
  | "email_at"
  | "created_at"
>;

/**
 * ver_ofertas. Sin id: las 200 más recientes de las visibles (7 días y aplicadas), con lo justo para no repetir (ni el texto de la
 * oferta, ni el guion, ni el correo, ni el CV adaptado). Con id: la oferta entera (aunque sea vieja), para valorarla, adaptar el CV,
 * escribir el correo o preparar la llamada.
 */
export async function listOffersForClaude(id?: string) {
  const { supabase } = await requireUser();
  const uploadedAt = await resumeUploadedAt(supabase);
  const today = todayISO();

  if (id) {
    const offer = z.string().uuid().safeParse(id).success
      ? await supabase.from("job_offers").select("*").eq("id", id).maybeSingle().then(must<JobOffer | null>)
      : null;
    if (!offer) return { error: NOT_FOUND };
    return {
      id: offer.id,
      titulo: offer.title,
      empresa: offer.company,
      fuente: offer.source,
      estado: offer.status,
      url: offer.url,
      ubicacion: offer.location,
      salario: offer.salary,
      publicada: offer.posted_on,
      fecha: offerDay(offer),
      contacto: offer.contact,
      descripcion: offer.description,
      cv_subido: uploadedAt !== null,
      valorada: offer.match_score !== null,
      encaje: offer.match_score,
      veredicto: offer.match_verdict,
      resumen: offer.match_summary,
      cuadra: offer.match_fits,
      falta: offer.match_gaps,
      no_cuadra: offer.match_mismatch,
      consejo: offer.match_advice,
      valorada_el: offer.rated_at,
      valoracion_desactualizada: offer.match_score !== null && isMatchStale(offer.rated_resume_at, uploadedAt),
      tiene_cv_adaptado: Boolean(offer.cv_text),
      cv_texto: offer.cv_text,
      carta: offer.cv_letter,
      cv_adaptado_el: offer.cv_at,
      tiene_correo: hasEmail(offer),
      para: offer.email_to,
      asunto: offer.email_subject,
      mensaje: offer.email_body,
      correo_el: offer.email_at,
      guion: offer.call_script,
      guion_el: offer.call_script_at,
    };
  }

  const rows = await supabase.from("job_offers").select(LIST_COLUMNS).or(visibleOr(today)).order("created_at", { ascending: false }).then(must<ListRow[]>);
  return {
    hoy: today,
    cv_subido: uploadedAt !== null,
    ofertas: rows
      .filter((o) => isVisible(o, today))
      .slice(0, LIST_FOR_CLAUDE)
      .map((o) => ({
        id: o.id,
        titulo: o.title,
        empresa: o.company,
        fuente: o.source,
        estado: o.status,
        url: o.url,
        // La fecha efectiva (publicación o, sin ella, el día en que se guardó).
        fecha: offerDay(o),
        encaje: o.match_score,
        // Sin valorar no hay nada que haya quedado viejo.
        valoracion_desactualizada: o.match_score !== null && isMatchStale(o.rated_resume_at, uploadedAt),
        tiene_cv_adaptado: Boolean(o.cv_text),
        tiene_correo: hasEmail(o),
        tiene_guion: Boolean(o.call_script_at),
      })),
  };
}

const SCREEN_COLUMNS = "id, title, company, source, status, location, salary, match_score, match_verdict, match_gaps, rated_resume_at, posted_on, email_subject, email_at, created_at";
type ScreenRow = Pick<
  JobOffer,
  | "id"
  | "title"
  | "company"
  | "source"
  | "status"
  | "location"
  | "salary"
  | "match_score"
  | "match_verdict"
  | "match_gaps"
  | "rated_resume_at"
  | "posted_on"
  | "email_subject"
  | "email_at"
  | "created_at"
>;

const countBy = <K extends string>(rows: ScreenRow[], keys: readonly K[], pick: (row: ScreenRow) => string) =>
  ({ todas: rows.length, ...Object.fromEntries(keys.map((key) => [key, rows.filter((row) => pick(row) === key).length])) }) as Record<K | "todas", number>;

const AGES: readonly AgeFilter[] = ["hoy", "3", "7"];
const ORDERS: readonly OfferOrder[] = ["encaje", "nuevas"];

/**
 * Pantalla Ofertas: las tarjetas con su antigüedad y los contadores de los filtros. Solo salen las de los últimos 7 días y las
 * aplicadas. `estado`, `fuente`, `edad` (`hoy`, `3` o `7`, por defecto `7`) y `orden` (`encaje`, por defecto, o `nuevas`) son los
 * valores de `?estado=`, `?fuente=`, `?edad=` y `?orden=`: lo que no sea válido se ignora. El contador de cada grupo de pastillas
 * cuenta con los otros filtros aplicados, así que coincide con lo que se ve al pulsarlo. No trae el texto de la oferta, el guion,
 * el CV adaptado ni el correo.
 */
export async function getOffersScreen(estado?: string, fuente?: string, edad?: string, orden?: string) {
  const { supabase } = await requireUser();
  const today = todayISO();
  const [rows, uploadedAt] = await Promise.all([
    supabase.from("job_offers").select(SCREEN_COLUMNS).or(visibleOr(today)).then(must<ScreenRow[]>),
    resumeUploadedAt(supabase),
  ]);

  const statuses = keysOf(JOB_STATUS);
  const sources = keysOf(JOB_SOURCES);
  const status = statuses.find((s) => s === estado) ?? null;
  const source = sources.find((s) => s === fuente) ?? null;
  const age = AGES.find((a) => a === edad) ?? "7";
  const order = ORDERS.find((o) => o === orden) ?? "encaje";

  const byStatus = (o: ScreenRow) => !status || o.status === status;
  const bySource = (o: ScreenRow) => !source || o.source === source;
  const aged = filterByAge(rows, age, today);

  return {
    cvUploaded: uploadedAt !== null,
    estado: (status ?? "todas") as JobStatus | "todas",
    fuente: (source ?? "todas") as JobSource | "todas",
    edad: age,
    orden: order,
    counts: {
      estado: countBy(aged.filter(bySource), statuses, (o) => o.status),
      fuente: countBy(aged.filter(byStatus), sources, (o) => o.source),
      edad: Object.fromEntries(AGES.map((a) => [a, filterByAge(rows.filter(byStatus).filter(bySource), a, today).length])) as Record<AgeFilter, number>,
    },
    offers: sortOffers(aged.filter(byStatus).filter(bySource), order).map((o) => {
      const day = offerDay(o);
      return {
        id: o.id,
        title: o.title,
        company: o.company,
        source: o.source,
        status: o.status,
        location: o.location,
        salary: o.salary,
        score: o.match_score,
        verdict: o.match_verdict,
        // Una valoración de un CV anterior al actual (o de un CV que ya no está).
        stale: o.match_score !== null && isMatchStale(o.rated_resume_at, uploadedAt),
        blockers: blockerCount(o.match_gaps ?? []),
        // La fecha efectiva y su etiqueta («Hoy», «Ayer», «Hace N días»).
        day,
        ageLabel: ageLabel(day, today),
        hasEmail: hasEmail(o),
      };
    }),
  };
}

/** Ficha de una oferta (con su CV adaptado en texto y su correo). null si no existe o no es del usuario. Ya no firma ningún PDF. */
export async function getOffer(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { supabase } = await requireUser();
  const [offer, uploadedAt] = await Promise.all([
    supabase.from("job_offers").select("*").eq("id", id).maybeSingle().then(must<JobOffer | null>),
    resumeUploadedAt(supabase),
  ]);
  if (!offer) return null;
  const day = offerDay(offer);
  return {
    offer,
    day,
    ageLabel: ageLabel(day, todayISO()),
    cvUploaded: uploadedAt !== null,
    stale: offer.match_score !== null && isMatchStale(offer.rated_resume_at, uploadedAt),
  };
}
