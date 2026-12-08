// STUB de la spec 013 (paso de tests): solo la firma que usan los tests.
import "server-only";

export async function getResumeScreen(): Promise<{
  userId: string;
  resume: { fileName: string; uploadedAt: string; url: string | null } | null;
  advice: Array<{ id: string; kind: "mejora" | "oferta" | "aprender"; title: string; body: string; createdAt: string; old: boolean }>;
}> {
  throw new Error("no implementado");
}
