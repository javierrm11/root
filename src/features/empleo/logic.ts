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

/** Encaje descendente (las sin valorar al final) y, a igualdad, la guardada más reciente arriba. No modifica la lista. */
export function sortOffers<T extends { match_score: number | null; created_at: string }>(offers: T[]): T[] {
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
