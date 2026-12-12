// Fórmulas del tema (spec 014, CA-3): lo que se acepta al guardar una fórmula y cómo se limpia y se compara. Puro.
import { describe, expect, it } from "vitest";
import { FormulaInput, FormulaItem, cleanFormula, formulaKey } from "./formula-input";

const ok = { titulo: "Área del círculo", formula: "\\pi r^2" };
const issue = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) => result.error?.issues[0]?.message;

describe("FormulaInput (CA-3)", () => {
  it("CA-3: acepta título y fórmula, con o sin explicación", () => {
    expect(FormulaInput.safeParse(ok).success).toBe(true);
    expect(FormulaInput.safeParse({ ...ok, explicacion: "r es el radio." }).success).toBe(true);
  });

  it("CA-3: el título vacío o de solo espacios se rechaza, y el de 121 letras también; el de 120 vale", () => {
    for (const titulo of ["", "   "]) {
      const result = FormulaInput.safeParse({ ...ok, titulo });
      expect(result.success, JSON.stringify(titulo)).toBe(false);
      expect(issue(result)).toBe("Escribe el título");
    }
    const long = FormulaInput.safeParse({ ...ok, titulo: "a".repeat(121) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("El título es demasiado largo (máx. 120 letras)");
    expect(FormulaInput.safeParse({ ...ok, titulo: "a".repeat(120) }).success).toBe(true);
  });

  it("CA-3: la fórmula vacía o de solo espacios se rechaza, y la de 2 001 letras también; la de 2 000 vale", () => {
    for (const formula of ["", "   "]) {
      const result = FormulaInput.safeParse({ ...ok, formula });
      expect(result.success, JSON.stringify(formula)).toBe(false);
      expect(issue(result)).toBe("Escribe la fórmula");
    }
    const long = FormulaInput.safeParse({ ...ok, formula: "x".repeat(2001) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("La fórmula es demasiado larga (máx. 2 000 letras)");
    expect(FormulaInput.safeParse({ ...ok, formula: "x".repeat(2000) }).success).toBe(true);
  });

  it("CA-3: una fórmula de solo $ queda vacía al limpiarla y entonces se rechaza", () => {
    for (const formula of ["$$ $$", "$$", "$ $", "  $$  "]) {
      expect(cleanFormula(formula), JSON.stringify(formula)).toBe("");
      const result = FormulaInput.safeParse({ ...ok, formula: cleanFormula(formula) });
      expect(result.success, JSON.stringify(formula)).toBe(false);
      expect(issue(result)).toBe("Escribe la fórmula");
    }
  });

  it("CA-3: la explicación de 601 letras se rechaza; la de 600 y la ausente valen", () => {
    const long = FormulaInput.safeParse({ ...ok, explicacion: "a".repeat(601) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("La explicación es demasiado larga (máx. 600 letras)");
    expect(FormulaInput.safeParse({ ...ok, explicacion: "a".repeat(600) }).success).toBe(true);
    expect(FormulaInput.safeParse({ ...ok, explicacion: undefined }).success).toBe(true);
  });

  it("CA-3: recorta los espacios de los extremos", () => {
    expect(FormulaInput.parse({ titulo: "  Área  ", formula: "  x^2  ", explicacion: "  Texto  " })).toEqual({
      titulo: "Área",
      formula: "x^2",
      explicacion: "Texto",
    });
  });
});

describe("FormulaItem (CA-3)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";

  it("CA-3: añade una id opcional, que si viene debe ser uuid", () => {
    expect(FormulaItem.safeParse(ok).success).toBe(true);
    expect(FormulaItem.safeParse({ ...ok, id: uuid }).success).toBe(true);
    expect(FormulaItem.safeParse({ ...ok, id: "123" }).success).toBe(false);
  });

  it("CA-3: conserva las reglas de FormulaInput", () => {
    expect(FormulaItem.safeParse({ ...ok, titulo: "" }).success).toBe(false);
    expect(FormulaItem.safeParse({ ...ok, formula: "x".repeat(2001) }).success).toBe(false);
    expect(FormulaItem.safeParse({ ...ok, explicacion: "a".repeat(601) }).success).toBe(false);
  });
});

describe("cleanFormula (CA-3)", () => {
  it("CA-3: quita los $$ o $ de los extremos y los espacios", () => {
    expect(cleanFormula("$$ \\frac{a}{b} $$")).toBe("\\frac{a}{b}");
    expect(cleanFormula("$x^2$")).toBe("x^2");
    expect(cleanFormula("  $$x^2$$  ")).toBe("x^2");
  });

  it("CA-3: deja como está lo que ya viene a pelo", () => {
    expect(cleanFormula("x^2")).toBe("x^2");
    expect(cleanFormula("  \\sum_{i=1}^{n} i  ")).toBe("\\sum_{i=1}^{n} i");
    expect(cleanFormula("")).toBe("");
  });
});

describe("formulaKey (CA-3)", () => {
  it("CA-3: es igual con o sin $, con otros espacios y con otras mayúsculas", () => {
    expect(formulaKey("$$a + b$$")).toBe(formulaKey("A+B"));
    expect(formulaKey("$$ X^2 $$")).toBe(formulaKey("x^2"));
    expect(formulaKey("  a  +  b  ")).toBe(formulaKey("a+b"));
  });

  it("CA-3: es distinta si la fórmula es otra", () => {
    expect(formulaKey("a+b")).not.toBe(formulaKey("a-b"));
    expect(formulaKey("x^2")).not.toBe(formulaKey("x^3"));
  });
});
