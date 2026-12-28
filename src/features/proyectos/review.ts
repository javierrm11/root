// Valoración de Claude de una idea de proyecto: esquemas que comparten el MCP, la acción y la pantalla.
import { z } from "zod";
import { IDEA_CRITERIA, SCOPES, keysOf, type IdeaCriterion } from "@/lib/constants";

/** Notas de 1 a 10 para los 7 criterios, todas obligatorias. */
export const IdeaScoresInput = z.object(
  Object.fromEntries(
    IDEA_CRITERIA.map((c) => [c.key, z.number().int().min(1).max(10).describe(`${c.label} (10 = lo mejor)`)]),
  ) as Record<IdeaCriterion, z.ZodNumber>,
);

/** Una idea nueva creada por Claude (MCP). Sin notas, los 7 criterios quedan en 5, como en la app. */
export const IdeaInput = z.object({
  titulo: z.string().trim().min(1).max(160).describe("La idea en una frase corta"),
  descripcion: z.string().trim().max(20_000).optional().describe("Qué problema resuelve, para quién y cómo"),
  notas: IdeaScoresInput.optional().describe("Nota del 1 al 10 en los 7 criterios; 10 es siempre lo mejor"),
  ambito: z.enum(keysOf(SCOPES)).optional().describe("«empresa» si es un producto o servicio para vender; «personal» (por defecto) si es para él o su portfolio"),
});

export const IdeaReviewText = z.string().trim().min(1).max(20_000);

/** Las notas guardadas (jsonb), o null si faltan o no son válidas. */
export function parseClaudeScores(json: unknown): Record<IdeaCriterion, number> | null {
  const parsed = IdeaScoresInput.safeParse(json);
  return parsed.success ? parsed.data : null;
}
