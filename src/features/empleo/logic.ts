// STUB del tester (spec 016): T1 lo sustituye entero. No es código de producción.
const pending = (): never => {
  throw new Error("no implementado");
};

export type MatchBand = "alto" | "medio" | "bajo";
export type Gap = { texto: string; gravedad: string };

export function matchBand(_score: number): MatchBand {
  return pending();
}

/** true si la valoración es de un CV anterior al actual (o ya no hay CV). */
export function isMatchStale(_ratedResumeAt: string | null, _resumeUploadedAt: string | null): boolean {
  return pending();
}

export function sortOffers<T extends { match_score: number | null; created_at: string }>(_offers: T[]): T[] {
  return pending();
}

export function blockerCount(_gaps: Gap[]): number {
  return pending();
}
