// STUB del tester (spec 016): T3 lo sustituye entero. No es código de producción.
import "server-only";
import type { CvInput, JobOffersInput, MatchInput } from "./input";

const pending = async (): Promise<never> => {
  throw new Error("no implementado");
};

export async function saveOffers(_input: JobOffersInput): Promise<{ error: string } | { guardadas: unknown[]; omitidas: unknown[] }> {
  return pending();
}
export async function saveMatch(_input: MatchInput): Promise<{ error: string } | { ok: true }> {
  return pending();
}
export async function saveAdaptedCv(_id: string, _cv: CvInput, _carta?: string): Promise<{ error: string } | { ok: true }> {
  return pending();
}
export async function saveCallScript(_id: string, _guion: string): Promise<{ error: string } | { ok: true }> {
  return pending();
}
export async function listOffersForClaude(_id?: string): Promise<unknown> {
  return pending();
}
export async function getOffersScreen(_estado?: string, _fuente?: string): Promise<unknown> {
  return pending();
}
export async function getOffer(_id: string): Promise<unknown> {
  return pending();
}
