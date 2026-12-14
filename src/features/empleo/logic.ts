// Empleo (spec 016 y 017): el tono del encaje, cuándo una valoración es de un CV anterior, el orden de la lista,
// la ventana de 7 días (fecha efectiva, qué se ve, etiqueta de antigüedad y filtro por edad) y cuántos puntos
// bloquean. Puro (sin servidor).
import { addDays, daysBetween, todayISO } from "@/lib/dates";

/** Días hacia atrás (y hoy) en los que una oferta es visible y se puede guardar. */
export const OFFER_WINDOW_DAYS = 7;

export type MatchBand = "alto" | "medio" | "bajo";
export type Gap = { texto: string; gravedad: string };

/** Tono del encaje: verde desde 75, ámbar de 50 a 74 y rojo por debajo. */
export function matchBand(score: number): MatchBand {
  if (score >= 75) return "alto";
  if (score >= 50) return "medio";
  return "bajo";
}

/**
 * true si la valoración es de un CV anterior al actual (o ya no hay CV).
 * Compara instantes, no textos: Postgres y JavaScript escriben la zona de forma distinta.
 * Una valoración sin CV registrado (null) cuenta como anterior solo si ahora hay CV.
 */
export function isMatchStale(ratedResumeAt: string | null, resumeUploadedAt: string | null): boolean {
  if (resumeUploadedAt === null) return ratedResumeAt !== null;
  if (ratedResumeAt === null) return true;
  return new Date(resumeUploadedAt).getTime() > new Date(ratedResumeAt).getTime();
}

/** Orden de la lista (`?orden=`): por encaje o por las más nuevas. */
export type OfferOrder = "encaje" | "nuevas";

/** Encaje descendente, con las sin valorar al final (un 0 está valorado). */
const byScore = (a: number | null, b: number | null) => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
};
const byCreated = (a: string, b: string) => new Date(b).getTime() - new Date(a).getTime();

/**
 * `encaje`: encaje descendente (las sin valorar al final) y, a igualdad, la guardada más reciente arriba. No modifica la lista.
 * `nuevas` (spec 017): fecha efectiva descendente, luego la guardada más tarde y luego el mejor encaje.
 */
export function sortOffers<T extends { match_score: number | null; created_at: string; posted_on?: string | null }>(offers: T[], orden: OfferOrder = "encaje"): T[] {
  return [...offers].sort((a, b) => {
    if (orden === "nuevas") {
      const day = offerDay({ posted_on: b.posted_on ?? null, created_at: b.created_at }).localeCompare(offerDay({ posted_on: a.posted_on ?? null, created_at: a.created_at }));
      return day || byCreated(a.created_at, b.created_at) || byScore(a.match_score, b.match_score);
    }
    return byScore(a.match_score, b.match_score) || byCreated(a.created_at, b.created_at);
  });
}

/** true si es un enlace http o https (lo único que se abre desde la ficha: nunca `javascript:` ni otros esquemas). */
export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Cuántos puntos de «te falta» bloquean (los que dan el chip «Te falta algo clave»). */
export function blockerCount(gaps: Gap[]): number {
  return gaps.filter((gap) => gap.gravedad === "bloquea").length;
}

// ─── Spec 017: la ventana de 7 días ─────────────────────────────────
// Todos son puros; `today` es el «hoy» de Madrid (YYYY-MM-DD).

/** Filtro de antigüedad de la lista (`?edad=`): hoy, hasta 3 días o hasta 7 días (con las aplicadas). */
export type AgeFilter = "hoy" | "3" | "7";
type Dated = { posted_on: string | null; created_at: string };

/**
 * La fecha efectiva de una oferta: `posted_on` o, sin ella, el día en que se guardó. `created_at` es un instante UTC:
 * se pasa a día de Madrid para que «hoy» no cambie a medianoche UTC.
 */
export function offerDay(offer: Dated): string {
  return offer.posted_on ?? todayISO(new Date(offer.created_at));
}

/** true si `day` está entre hace 7 días y hoy, los dos incluidos. */
export function isInWindow(day: string, today: string): boolean {
  return day >= addDays(today, -OFFER_WINDOW_DAYS) && day <= today;
}

/** Lo que enseña la lista: lo de la ventana de 7 días y, además, lo marcado «aplicada» (sin importar su edad). */
export function isVisible(offer: Dated & { status: string }, today: string): boolean {
  return offer.status === "aplicada" || isInWindow(offerDay(offer), today);
}

/** «Hoy», «Ayer» o «Hace N días». */
export function ageLabel(day: string, today: string): string {
  const days = daysBetween(day, today);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  return `Hace ${days} días`;
}

/** Filtra por antigüedad: `7` = las visibles (ventana y aplicadas); `3` y `hoy` solo lo que de verdad es de esos días. */
export function filterByAge<T extends Dated & { status: string }>(offers: T[], edad: AgeFilter, today: string): T[] {
  if (edad === "7") return offers.filter((offer) => isVisible(offer, today));
  const first = addDays(today, edad === "3" ? -3 : 0);
  return offers.filter((offer) => {
    const day = offerDay(offer);
    return day >= first && day <= today;
  });
}
