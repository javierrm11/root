import { describe, expect, it } from "vitest";
import { IDEA_CRITERIA, type IdeaCriterion } from "@/lib/constants";
import { ideaReviewPrompt, isReviewStale, reviewBasis, sameScores } from "./logic";
import { IdeaReviewText, IdeaScoresInput, parseClaudeScores } from "./review";

const all = (n: number) => Object.fromEntries(IDEA_CRITERIA.map((c) => [c.key, n])) as Record<IdeaCriterion, number>;

describe("mensaje para Claude (CA-2)", () => {
  it("lleva el título, el id y las tres herramientas", () => {
    const text = ideaReviewPrompt({ id: "X", title: "T" });
    expect(text.startsWith("Con root:")).toBe(true);
    for (const part of ["«T»", "idea_id X", "ver_idea", "proyectos_y_finanzas", "guardar_valoracion_idea"]) {
      expect(text).toContain(part);
    }
  });
});

describe("esquemas (CA-8, CA-9)", () => {
  it("las notas son 7 enteros de 1 a 10", () => {
    expect(IdeaScoresInput.safeParse(all(7)).success).toBe(true);
    for (const bad of [0, 11, 7.5]) expect(IdeaScoresInput.safeParse({ ...all(5), pain: bad }).success).toBe(false);
    const missing: Partial<Record<IdeaCriterion, number>> = all(5);
    delete missing.pain;
    expect(IdeaScoresInput.safeParse(missing).success).toBe(false);
    expect(parseClaudeScores(missing)).toBeNull();
    expect(parseClaudeScores(null)).toBeNull();
    expect(parseClaudeScores(all(3))).toEqual(all(3));
  });

  it("el análisis no puede estar vacío ni pasar de 20 000 letras", () => {
    for (const bad of ["", "   ", "x".repeat(20_001)]) expect(IdeaReviewText.safeParse(bad).success).toBe(false);
    expect(IdeaReviewText.safeParse("## Veredicto").success).toBe(true);
  });
});

describe("desactualizada y notas iguales (CA-19, CA-20)", () => {
  const idea = { title: "App", description: "Apuntes" };
  const reviewed = { ...idea, claude_review: "ok", claude_review_basis: reviewBasis(idea) };

  it("solo avisa si cambia el título o la descripción", () => {
    expect(isReviewStale(reviewed)).toBe(false);
    expect(isReviewStale({ ...reviewed, title: "Otra" })).toBe(true);
    expect(isReviewStale({ ...reviewed, description: null })).toBe(true);
    expect(isReviewStale({ ...idea, claude_review: null, claude_review_basis: null })).toBe(false);
  });

  it("sameScores compara los 7 criterios", () => {
    expect(sameScores(all(5), all(5))).toBe(true);
    expect(sameScores(all(5), { ...all(5), fit: 6 })).toBe(false);
  });
});
