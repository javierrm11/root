// Valoración de Claude de una idea de proyecto: esquemas que comparten el MCP, la acción y la pantalla.
import { z } from "zod";
import { IDEA_CRITERIA, type IdeaCriterion } from "@/lib/constants";

/** Notas de 1 a 10 para los 7 criterios, todas obligatorias. */
export const IdeaScoresInput = z.object(
  Object.fromEntries(
    IDEA_CRITERIA.map((c) => [c.key, z.number().int().min(1).max(10).describe(`${c.label} (10 = lo mejor)`)]),
  ) as Record<IdeaCriterion, z.ZodNumber>,
);

export const IdeaReviewText = z.string().trim().min(1).max(20_000);

/** Las notas guardadas (jsonb), o null si faltan o no son válidas. */
export function parseClaudeScores(json: unknown): Record<IdeaCriterion, number> | null {
  const parsed = IdeaScoresInput.safeParse(json);
  return parsed.success ? parsed.data : null;
}
