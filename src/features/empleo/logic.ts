// Empleo (spec 016): el tono del encaje, cuándo una valoración es de un CV anterior, el orden de la lista y
// cuántos puntos bloquean. Puro (sin servidor).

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

/**
 * `encaje`: encaje descendente (las sin valorar al final) y, a igualdad, la guardada más reciente arriba. No modifica la lista.
 * `nuevas` (spec 017): fecha efectiva descendente, luego la guardada más tarde y luego el mejor encaje.
 */
export function sortOffers<T extends { match_score: number | null; created_at: string; posted_on?: string | null }>(offers: T[], orden: OfferOrder = "encaje"): T[] {
  // STUB del tester (spec 017): el orden «nuevas» lo implementa T1.
  if (orden === "nuevas") throw new Error("no implementado: sortOffers(…, \"nuevas\") (spec 017)");
  return [...offers].sort((a, b) => {
    if (a.match_score !== b.match_score) {
      if (a.match_score === null) return 1;
      if (b.match_score === null) return -1;
      return b.match_score - a.match_score;
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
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
// STUB del tester (spec 017): T1 los implementa. Todos son puros; `today` es el «hoy» de Madrid (YYYY-MM-DD).

/** Filtro de antigüedad de la lista (`?edad=`): hoy, hasta 3 días o hasta 7 días (con las aplicadas). */
export type AgeFilter = "hoy" | "3" | "7";
type Dated = { posted_on: string | null; created_at: string };

/** La fecha efectiva de una oferta: `posted_on` o, sin ella, el día (en Madrid) en que se guardó. */
export function offerDay(offer: Dated): string {
  void offer;
  throw new Error("no implementado: offerDay (spec 017)");
}

/** true si `day` está entre hace 7 días y hoy, los dos incluidos. */
export function isInWindow(day: string, today: string): boolean {
  void day;
  void today;
  throw new Error("no implementado: isInWindow (spec 017)");
}

/** Lo que enseña la lista: lo de la ventana de 7 días y, además, lo marcado «aplicada» (sin importar su edad). */
export function isVisible(offer: Dated & { status: string }, today: string): boolean {
  void offer;
  void today;
  throw new Error("no implementado: isVisible (spec 017)");
}

/** «Hoy», «Ayer» o «Hace N días». */
export function ageLabel(day: string, today: string): string {
  void day;
  void today;
  throw new Error("no implementado: ageLabel (spec 017)");
}

/** Filtra por antigüedad: `7` = las visibles (ventana y aplicadas); `3` y `hoy` solo lo que de verdad es de esos días. */
export function filterByAge<T extends Dated & { status: string }>(offers: T[], edad: AgeFilter, today: string): T[] {
  void offers;
  void edad;
  void today;
  throw new Error("no implementado: filterByAge (spec 017)");
}
