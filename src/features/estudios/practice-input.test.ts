// Esquemas y reglas puras de una tanda (spec 012): título, fuente del método y validación de ejercicios.
import { describe, expect, it } from "vitest";
import type { PracticeMode } from "@/lib/constants";
import {
  GUIDE_SOURCE_REQUIRED,
  GuideSourceInput,
  PracticeCorrectionInput,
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

// ─── Spec 019: modo examen ─────────────────────────────────────────

// `examen` aún no está en el catálogo (T1 lo añade): el cast evita que el test dependa de ese orden.
const EXAMEN = "examen" as PracticeMode;

describe("checkItems e itemFields con modalidad examen (spec 019, CA-2)", () => {
  /** El error de checkItems en examen (si no hay, un texto que haga fallar el `toMatch` con un mensaje claro). */
  const error = (items: PracticeItemInput[]) => checkItems(EXAMEN, items) ?? "(sin error: el examen se aceptó)";
  const exam: PracticeItemInput = { enunciado: "Calcula el árbol mínimo", pista: "Ordena las aristas", solucion: "Criterios: 1 punto por ordenar. Solución: ..." };

  it("CA-2: un examen con enunciado y solucion (criterios del profesor) es válido, con o sin pista", () => {
    expect(checkItems(EXAMEN, [exam, { enunciado: "Otro", solucion: "Criterios" }])).toBeNull();
  });

  it("CA-2: un examen sin solucion no vale, y el error nombra el ejercicio", () => {
    expect(error([{ enunciado: "Sin criterios" } as PracticeItemInput])).toMatch(/^El ejercicio 1 /);
    expect(error([exam, { enunciado: "Sin criterios", solucion: "" }])).toMatch(/^El ejercicio 2 /);
  });

  it("CA-2: un examen rechaza opciones, opción correcta y respuesta (resultado), y el error nombra el ejercicio", () => {
    expect(error([{ ...exam, opciones: ["a", "b"] }])).toMatch(/^El ejercicio 1 /);
    expect(error([exam, { ...exam, correcta: 0 }])).toMatch(/^El ejercicio 2 /);
    expect(error([{ ...exam, resultado: "4" }])).toMatch(/^El ejercicio 1 /);
  });

  it("CA-2: una tanda sin ejercicios no vale tampoco en examen", () => {
    expect(checkItems(EXAMEN, [])).toBe("La tanda no tiene ejercicios");
  });

  it("CA-2: las demás modalidades siguen igual (test pide opciones; desarrollo admite resultado; ninguna rechaza lo de antes)", () => {
    expect(checkItems("test", [{ enunciado: "x", solucion: "y" }])).toBe("El ejercicio 1 es de test: necesita opciones y el índice de la correcta");
    expect(checkItems("test", [{ enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, solucion: "4" }])).toBeNull();
    expect(checkItems("desarrollo", [{ enunciado: "Calcula", resultado: "4", solucion: "Pasos" }])).toBeNull();
  });

  it("CA-2: itemFields de un examen guarda enunciado, pista y criterios, sin opciones, correcta ni resultado", () => {
    expect(itemFields(EXAMEN, exam, 2)).toEqual({
      position: 2,
      question: "Calcula el árbol mínimo",
      options: null,
      correct_option: null,
      answer: null,
      hint: "Ordena las aristas",
      solution: "Criterios: 1 punto por ordenar. Solución: ...",
    });
    expect(itemFields(EXAMEN, { enunciado: "E", solucion: "S" }, 0)).toMatchObject({ options: null, correct_option: null, answer: null, hint: null });
  });
});

describe("PracticeCorrectionInput (spec 019, CA-5)", () => {
  const SET = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const base = { practice_set_id: SET, nota: 7.5, comentario: "Bien planteado." };
  const ok = (fields: Record<string, unknown>) => PracticeCorrectionInput.safeParse({ ...base, ...fields }).success;

  it("CA-5: una corrección válida, sin comentarios por ejercicio, se acepta", () => {
    expect(PracticeCorrectionInput.safeParse(base).success).toBe(true);
    expect(ok({ ejercicios: [{ id: A, comentario: "Bien" }, { id: B, comentario: "Falta justificar" }] })).toBe(true);
  });

  it("CA-5: la nota va de 0 a 10: −0,1 y 10,1 se rechazan; 0 y 10 se aceptan", () => {
    expect(ok({ nota: -0.1 })).toBe(false);
    expect(ok({ nota: 10.1 })).toBe(false);
    expect(ok({ nota: 0 })).toBe(true);
    expect(ok({ nota: 10 })).toBe(true);
    expect(ok({ nota: "7" })).toBe(false);
  });

  it("CA-5: la nota se redondea a 1 decimal", () => {
    const nota = (value: number) => (PracticeCorrectionInput.parse({ ...base, nota: value }) as { nota: number }).nota;
    expect(nota(7.25)).toBe(7.3);
    expect(nota(8.34)).toBe(8.3);
    expect(nota(7.96)).toBe(8);
    expect(nota(0)).toBe(0);
    expect(nota(10)).toBe(10);
  });

  it("CA-5: el comentario general va de 1 a 4 000 letras", () => {
    expect(ok({ comentario: "" })).toBe(false);
    expect(ok({ comentario: "a" })).toBe(true);
    expect(ok({ comentario: "a".repeat(4000) })).toBe(true);
    expect(ok({ comentario: "a".repeat(4001) })).toBe(false);
  });

  it("CA-5: el comentario de cada ejercicio va de 1 a 1 500 letras", () => {
    expect(ok({ ejercicios: [{ id: A, comentario: "a".repeat(1500) }] })).toBe(true);
    expect(ok({ ejercicios: [{ id: A, comentario: "a".repeat(1501) }] })).toBe(false);
    expect(ok({ ejercicios: [{ id: A, comentario: "" }] })).toBe(false);
  });

  it("CA-5: las ids de ejercicio repetidas y las que no son uuid se rechazan", () => {
    expect(ok({ ejercicios: [{ id: A, comentario: "Uno" }, { id: A, comentario: "Otra vez" }] })).toBe(false);
    expect(ok({ ejercicios: [{ id: "123", comentario: "Uno" }] })).toBe(false);
  });

  it("CA-5: la tanda tiene que ser un uuid", () => {
    expect(ok({ practice_set_id: "123" })).toBe(false);
    expect(PracticeCorrectionInput.safeParse({ nota: 5, comentario: "x" }).success).toBe(false);
  });
});
