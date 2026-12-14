import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NO_RESUME } from "@/features/curriculum/input";
import { JOB_SOURCES, JOB_STATUS, keysOf, type JobSource, type JobStatus } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { removePaths, signPaths } from "@/lib/storage";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { JobOffer } from "@/lib/types";
import { renderCvPdf } from "./cv-pdf";
import { CvInput, JobOffersInput, MAX_OFFERS, MatchInput, OFFERS_FOLDER, offerKey, type JobOfferInput } from "./input";
import { blockerCount, isMatchStale, sortOffers } from "./logic";

// Ofertas de empleo (spec 016): guardado y lectura. Las guarda Claude por MCP (y el usuario a mano, con `addOffer`).

export const NOT_FOUND = "Oferta no encontrada";
export const OFFERS_FULL = `Ya tienes ${MAX_OFFERS} ofertas, que es el máximo: borra o descarta algunas desde la pestaña Ofertas antes de guardar más`;

/** Las que ve Claude sin pedir una en concreto: las más recientes. */
const LIST_FOR_CLAUDE = 200;

/** El guion de la llamada (Markdown) y la carta del CV adaptado: los límites coinciden con los `check` de `job_offers`. */
export const CallScriptInput = z.string().trim().min(1, "El guion está vacío").max(12_000, "El guion es demasiado largo (máx. 12 000 letras)");
export const CoverLetterInput = z.string().trim().max(3000, "La carta es demasiado larga (máx. 3 000 letras)").optional();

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
 * Inserta las ofertas que aún no estén (por `dedupe_key`, también dentro del propio lote) y devuelve las guardadas y las omitidas.
 * Respeta el tope por usuario: si las nuevas no caben, no guarda ninguna. Lo usan Claude y el formulario de «Añadir una oferta».
 */
export async function insertOffers(supabase: Db, offers: JobOfferInput[]): Promise<{ error: string } | { guardadas: Saved[]; omitidas: Skipped[] }> {
  const known = new Set((await supabase.from("job_offers").select("dedupe_key").then(must<Array<{ dedupe_key: string }>>)).map((r) => r.dedupe_key));
  const stored = known.size;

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
    posted_on: offer.publicada || null,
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
const resumeUploadedAt = (supabase: Db) =>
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
 * guardar_cv_adaptado: monta el PDF y lo guarda en la oferta. Orden pensado para no dejar archivos sueltos: se valida,
 * se monta el PDF, se sube, se actualiza la fila (si falla se borra el PDF nuevo) y solo entonces se borra el anterior.
 * Sin carta, se conserva la que hay.
 */
export async function saveAdaptedCv(id: string, cv: unknown, carta?: string): Promise<{ error: string } | { ok: true; title: string }> {
  const parsedCv = CvInput.safeParse(cv);
  if (!parsedCv.success) return { error: parsedCv.error.issues[0].message };
  const parsedLetter = CoverLetterInput.safeParse(carta);
  if (!parsedLetter.success) return { error: parsedLetter.error.issues[0].message };
  const letter = parsedLetter.data || null;

  const { supabase, userId } = await requireUser();
  const offer = await supabase.from("job_offers").select("id, title, cv_path").eq("id", id).maybeSingle().then(must<Pick<JobOffer, "id" | "title" | "cv_path"> | null>);
  if (!offer) return { error: NOT_FOUND };

  let pdf: Uint8Array;
  try {
    pdf = await renderCvPdf(parsedCv.data);
  } catch (error) {
    return { error: `No se pudo montar el PDF: ${error instanceof Error ? error.message : "error desconocido"}` };
  }
  const path = `${userId}/${OFFERS_FOLDER}/${randomUUID()}.pdf`;
  const uploaded = await supabase.storage.from(FILES_BUCKET).upload(path, pdf, { contentType: "application/pdf" });
  if (uploaded.error) return { error: uploaded.error.message };

  const written = await supabase
    .from("job_offers")
    .update({ cv_path: path, cv_at: new Date().toISOString(), ...(letter ? { cv_letter: letter } : {}) })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (written.error || !written.data) {
    await removePaths(supabase, [path]);
    return { error: written.error?.message ?? NOT_FOUND };
  }
  await removePaths(supabase, [offer.cv_path]);
  return { ok: true, title: offer.title };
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

const LIST_COLUMNS = "id, title, company, source, status, url, match_score, rated_resume_at, cv_path, call_script_at, created_at";
type ListRow = Pick<JobOffer, "id" | "title" | "company" | "source" | "status" | "url" | "match_score" | "rated_resume_at" | "cv_path" | "call_script_at" | "created_at">;

/**
 * ver_ofertas. Sin id: las 200 más recientes con lo justo para no repetir (ni el texto de la oferta ni el guion).
 * Con id: la oferta entera, para valorarla, adaptar el CV o preparar la llamada.
 */
export async function listOffersForClaude(id?: string) {
  const { supabase } = await requireUser();
  const uploadedAt = await resumeUploadedAt(supabase);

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
      tiene_cv_adaptado: Boolean(offer.cv_path),
      carta: offer.cv_letter,
      cv_adaptado_el: offer.cv_at,
      guion: offer.call_script,
      guion_el: offer.call_script_at,
    };
  }

  const rows = await supabase
    .from("job_offers")
    .select(LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LIST_FOR_CLAUDE)
    .then(must<ListRow[]>);
  return {
    hoy: todayISO(),
    cv_subido: uploadedAt !== null,
    ofertas: rows.map((o) => ({
      id: o.id,
      titulo: o.title,
      empresa: o.company,
      fuente: o.source,
      estado: o.status,
      url: o.url,
      encaje: o.match_score,
      // Sin valorar no hay nada que haya quedado viejo.
      valoracion_desactualizada: o.match_score !== null && isMatchStale(o.rated_resume_at, uploadedAt),
      tiene_cv_adaptado: Boolean(o.cv_path),
      tiene_guion: Boolean(o.call_script_at),
    })),
  };
}

const SCREEN_COLUMNS = "id, title, company, source, status, location, salary, match_score, match_verdict, match_gaps, rated_resume_at, created_at";
type ScreenRow = Pick<
  JobOffer,
  "id" | "title" | "company" | "source" | "status" | "location" | "salary" | "match_score" | "match_verdict" | "match_gaps" | "rated_resume_at" | "created_at"
>;

const countBy = <K extends string>(rows: ScreenRow[], keys: readonly K[], pick: (row: ScreenRow) => string) =>
  ({ todas: rows.length, ...Object.fromEntries(keys.map((key) => [key, rows.filter((row) => pick(row) === key).length])) }) as Record<K | "todas", number>;

/**
 * Pantalla Ofertas: las tarjetas ordenadas por encaje (las sin valorar al final) y los contadores de los filtros.
 * `estado` y `fuente` son los valores de `?estado=` y `?fuente=`: lo que no sea válido se ignora. El contador de cada filtro
 * cuenta con el otro filtro aplicado, así que coincide con lo que se ve al pulsarlo. No trae el texto de la oferta ni el guion.
 */
export async function getOffersScreen(estado?: string, fuente?: string) {
  const { supabase } = await requireUser();
  const [rows, uploadedAt] = await Promise.all([supabase.from("job_offers").select(SCREEN_COLUMNS).then(must<ScreenRow[]>), resumeUploadedAt(supabase)]);

  const statuses = keysOf(JOB_STATUS);
  const sources = keysOf(JOB_SOURCES);
  const status = statuses.find((s) => s === estado) ?? null;
  const source = sources.find((s) => s === fuente) ?? null;

  const visible = rows.filter((o) => (!status || o.status === status) && (!source || o.source === source));
  return {
    cvUploaded: uploadedAt !== null,
    estado: (status ?? "todas") as JobStatus | "todas",
    fuente: (source ?? "todas") as JobSource | "todas",
    counts: {
      estado: countBy(
        rows.filter((o) => !source || o.source === source),
        statuses,
        (o) => o.status,
      ),
      fuente: countBy(
        rows.filter((o) => !status || o.status === status),
        sources,
        (o) => o.source,
      ),
    },
    offers: sortOffers(visible).map((o) => ({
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
    })),
  };
}

/** Ficha de una oferta, con la URL firmada del PDF del CV adaptado. null si no existe o no es del usuario. */
export async function getOffer(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { supabase } = await requireUser();
  const [offer, uploadedAt] = await Promise.all([
    supabase.from("job_offers").select("*").eq("id", id).maybeSingle().then(must<JobOffer | null>),
    resumeUploadedAt(supabase),
  ]);
  if (!offer) return null;
  const urls = await signPaths(supabase, [offer.cv_path]);
  return {
    offer,
    cvUrl: offer.cv_path ? (urls.get(offer.cv_path) ?? null) : null,
    cvUploaded: uploadedAt !== null,
    stale: offer.match_score !== null && isMatchStale(offer.rated_resume_at, uploadedAt),
  };
}
