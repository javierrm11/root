// Currículum (spec 013): lo que puede guardar Claude como recomendación.
import { describe, expect, it } from "vitest";
import { ResumeAdviceInput } from "./input";

const ok = { tipo: "mejora", titulo: "Ordena la experiencia", texto: "## Cambios" };
const issue = (input: Record<string, unknown>) => ResumeAdviceInput.safeParse(input).error?.issues[0]?.message;

describe("recomendación del CV (CA-7)", () => {
  it("CA-7: acepta los tres tipos y ningún otro", () => {
    for (const tipo of ["mejora", "oferta", "aprender"]) expect(ResumeAdviceInput.safeParse({ ...ok, tipo }).success, tipo).toBe(true);
    expect(ResumeAdviceInput.safeParse({ ...ok, tipo: "otro" }).success).toBe(false);
  });

  it("CA-7: el título va de 1 a 120 letras", () => {
    for (const titulo of ["", "   "]) expect(issue({ ...ok, titulo })).toBe("Ponle un título a la recomendación");
    expect(issue({ ...ok, titulo: "a".repeat(121) })).toBe("El título es demasiado largo (máx. 120 letras)");
    expect(ResumeAdviceInput.safeParse({ ...ok, titulo: "a".repeat(120) }).success).toBe(true);
  });

  it("CA-7: el texto va de 1 a 30 000 letras", () => {
    for (const texto of ["", "   "]) expect(issue({ ...ok, texto })).toBe("La recomendación está vacía");
    expect(issue({ ...ok, texto: "a".repeat(30_001) })).toBe("La recomendación es demasiado larga (máx. 30 000 letras)");
    expect(ResumeAdviceInput.safeParse({ ...ok, texto: "a".repeat(30_000) }).success).toBe(true);
  });

  it("CA-7: recorta los espacios de los extremos antes de contar", () => {
    const parsed = ResumeAdviceInput.parse({ tipo: "oferta", titulo: `  ${"a".repeat(120)}  `, texto: "\n## Texto\n  " });
    expect(parsed).toEqual({ tipo: "oferta", titulo: "a".repeat(120), texto: "## Texto" });
  });
});
