// Esquemas y reglas puras de una tanda (spec 012): título, fuente del método y validación de ejercicios.
import { describe, expect, it } from "vitest";
import {
  GUIDE_SOURCE_REQUIRED,
  GuideSourceInput,
  PracticeTitleInput,
  checkItems,
  itemFields,
  type PracticeItemInput,
} from "./practice-input";

const message = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) => result.error?.issues[0]?.message;

describe("título de la tanda (CA-8)", () => {
  it("CA-8: recorta los espacios de los extremos", () => {
    expect(PracticeTitleInput.parse("  Kruskal 1  ")).toBe("Kruskal 1");
  });

  it("CA-8: rechaza uno vacío o de solo espacios, con su mensaje", () => {
    for (const title of ["", "   "]) {
      const result = PracticeTitleInput.safeParse(title);
      expect(result.success, JSON.stringify(title)).toBe(false);
      expect(message(result)).toBe("Ponle un título a la tanda");
    }
  });

  it("CA-8: acepta 120 letras y rechaza 121, con su mensaje", () => {
    expect(PracticeTitleInput.safeParse("a".repeat(120)).success).toBe(true);
    const long = PracticeTitleInput.safeParse("a".repeat(121));
    expect(long.success).toBe(false);
    expect(message(long)).toBe("El título es demasiado largo (máx. 120 letras)");
  });
});

describe("fuente del método de la guía (CA-4)", () => {
  it("CA-4: recorta, acepta 300 letras y rechaza 301, con su mensaje", () => {
    expect(GuideSourceInput.parse("  Tema 3.pdf, pág. 12  ")).toBe("Tema 3.pdf, pág. 12");
    expect(GuideSourceInput.safeParse("a".repeat(300)).success).toBe(true);
    const long = GuideSourceInput.safeParse("a".repeat(301));
    expect(long.success).toBe(false);
    expect(message(long)).toBe("La fuente es demasiado larga (máx. 300 letras)");
  });

  it("CA-4: el mensaje de la fuente obligatoria es el de la spec", () => {
    expect(GUIDE_SOURCE_REQUIRED).toBe("Indica la fuente: el archivo y la página donde la profesora explica el método");
  });
});

describe("checkItems (CA-13)", () => {
  const test: PracticeItemInput = { enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, solucion: "4" };
  const open: PracticeItemInput = { enunciado: "Calcula", solucion: "Pasos", resultado: "4" };

  it("CA-13: una tanda sin ejercicios no vale, sea cual sea la modalidad", () => {
    expect(checkItems("test", [])).toBe("La tanda no tiene ejercicios");
    expect(checkItems("desarrollo", [])).toBe("La tanda no tiene ejercicios");
  });

  it("CA-13: en test, cada ejercicio necesita opciones y una correcta dentro de rango", () => {
    expect(checkItems("test", [test, test])).toBeNull();
    const need = "es de test: necesita opciones y el índice de la correcta";
    expect(checkItems("test", [test, { enunciado: "x", solucion: "y" }])).toBe(`El ejercicio 2 ${need}`);
    expect(checkItems("test", [{ ...test, correcta: undefined }])).toBe(`El ejercicio 1 ${need}`);
    expect(checkItems("test", [{ ...test, correcta: 2 }])).toBe(`El ejercicio 1 ${need}`);
  });

  it("CA-13: en desarrollo no hacen falta opciones", () => {
    expect(checkItems("desarrollo", [open])).toBeNull();
  });
});

describe("itemFields", () => {
  it("test: guarda opciones y correcta, y no el resultado", () => {
    expect(
      itemFields("test", { enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, resultado: "4", pista: "suma", solucion: "4" }, 3),
    ).toEqual({ position: 3, question: "¿2+2?", options: ["3", "4"], correct_option: 1, answer: null, hint: "suma", solution: "4" });
  });

  it("desarrollo: ignora opciones y correcta, y guarda el resultado", () => {
    expect(itemFields("desarrollo", { enunciado: "Calcula", opciones: ["a", "b"], correcta: 0, resultado: "4", solucion: "Pasos" }, 0)).toEqual({
      position: 0,
      question: "Calcula",
      options: null,
      correct_option: null,
      answer: "4",
      hint: null,
      solution: "Pasos",
    });
  });
});
