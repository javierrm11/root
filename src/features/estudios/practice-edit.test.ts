// Reconciliación de una edición de tanda (spec 012, CA-12 a CA-14): pura, sin base de datos.
import { describe, expect, it } from "vitest";
import type { PracticeMode } from "@/lib/constants";
import { PracticeEditInput, editOutcome, planPracticeEdit, type ExistingItem, type PracticeEditPlan } from "./practice-edit";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const ID3 = "33333333-3333-4333-8333-333333333333";
const ID4 = "44444444-4444-4444-8444-444444444444";
const FOREIGN = "99999999-9999-4999-8999-999999999999";

const OPTIONS = ["a", "b", "c"];

/** Un ejercicio de test que ya está en la tanda. Por defecto, respondido y fallado (marcó la b, la correcta es la a). */
const existing = (id: string, over: Partial<ExistingItem> = {}): ExistingItem => ({
  id,
  question: `Enunciado ${id.slice(0, 2)}`,
  options: OPTIONS,
  correct_option: 0,
  chosen_option: 1,
  correct: false,
  ...over,
});

/** Lo que manda Claude para ese ejercicio: igual que está, salvo lo que se cambie. */
const same = (item: ExistingItem, over: Record<string, unknown> = {}) => ({
  id: item.id,
  enunciado: item.question,
  opciones: item.options ?? undefined,
  correcta: item.correct_option ?? undefined,
  solucion: "Solución",
  ...over,
});

const fresh = (over: Record<string, unknown> = {}) => ({ enunciado: "Nuevo", opciones: ["x", "y"], correcta: 0, solucion: "Sol", ...over });

function plan(result: PracticeEditPlan | { error: string }): PracticeEditPlan {
  if ("error" in result) throw new Error(`Se esperaba un plan y dio error: ${result.error}`);
  return result;
}

describe("planPracticeEdit: conservar lo que no cambia (CA-12)", () => {
  it("CA-12: mismo enunciado y opciones con otra pista → se actualiza y se conserva la respuesta", () => {
    const a = existing(ID1);
    const result = plan(planPracticeEdit("test", [a], [same(a, { pista: "Nueva pista" })]));
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0].id).toBe(ID1);
    expect(result.updates[0].fields).toMatchObject({ position: 0, question: a.question, hint: "Nueva pista", solution: "Solución" });
    for (const key of ["chosen_option", "correct", "answered_at"]) expect(result.updates[0].fields).not.toHaveProperty(key);
    expect(result.resets).toEqual([]);
    expect(result.inserts).toEqual([]);
    expect(result.deletes).toEqual([]);
    expect(result.answers).toEqual([false]);
  });

  it("CA-12: solo cambia la correcta y lo marcado coincide con la nueva → acierta", () => {
    const a = existing(ID1, { chosen_option: 1, correct: false });
    const result = plan(planPracticeEdit("test", [a], [same(a, { correcta: 1 })]));
    expect(result.updates[0].fields).toMatchObject({ correct_option: 1, correct: true });
    expect(result.updates[0].fields).not.toHaveProperty("chosen_option");
    expect(result.resets).toEqual([]);
    expect(result.answers).toEqual([true]);
  });

  it("CA-12: solo cambia la correcta y lo marcado no coincide con la nueva → falla", () => {
    const a = existing(ID1, { chosen_option: 1, correct: false });
    const result = plan(planPracticeEdit("test", [a], [same(a, { correcta: 2 })]));
    expect(result.updates[0].fields).toMatchObject({ correct_option: 2, correct: false });
    expect(result.resets).toEqual([]);
    expect(result.answers).toEqual([false]);
  });

  it("CA-12: solo cambia la correcta y un acierto pasa a fallo", () => {
    const a = existing(ID1, { chosen_option: 0, correct: true });
    const result = plan(planPracticeEdit("test", [a], [same(a, { correcta: 1 })]));
    expect(result.updates[0].fields).toMatchObject({ correct_option: 1, correct: false });
    expect(result.answers).toEqual([false]);
  });

  it("CA-12: solo cambia la correcta pero estaba sin responder → sigue sin responder, sin campos de respuesta", () => {
    const a = existing(ID1, { chosen_option: null, correct: null });
    const result = plan(planPracticeEdit("test", [a], [same(a, { correcta: 2 })]));
    expect(result.updates[0].fields).toMatchObject({ correct_option: 2 });
    for (const key of ["chosen_option", "correct", "answered_at"]) expect(result.updates[0].fields).not.toHaveProperty(key);
    expect(result.resets).toEqual([]);
    expect(result.answers).toEqual([null]);
  });
});

describe("planPracticeEdit: lo que borra la respuesta (CA-12)", () => {
  it("CA-12: otro enunciado → se actualiza y se borra la respuesta", () => {
    const a = existing(ID1);
    const result = plan(planPracticeEdit("test", [a], [same(a, { enunciado: "Otro enunciado" })]));
    expect(result.resets).toEqual([ID1]);
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0].id).toBe(ID1);
    expect(result.updates[0].fields).toMatchObject({ question: "Otro enunciado", chosen_option: null, correct: null, answered_at: null });
    expect(result.answers).toEqual([null]);
  });

  it("CA-12: otras opciones (aunque el enunciado sea el mismo) → se borra la respuesta", () => {
    const a = existing(ID1);
    for (const opciones of [["a", "b", "d"], ["a", "b"], ["b", "a", "c"]]) {
      const result = plan(planPracticeEdit("test", [a], [same(a, { opciones })]));
      expect(result.resets, JSON.stringify(opciones)).toEqual([ID1]);
      expect(result.updates[0].fields).toMatchObject({ options: opciones, chosen_option: null, correct: null, answered_at: null });
    }
  });

  it("CA-12: cambiar a la vez el enunciado y la correcta también borra la respuesta", () => {
    const a = existing(ID1);
    const result = plan(planPracticeEdit("test", [a], [same(a, { enunciado: "Otro", correcta: 1 })]));
    expect(result.resets).toEqual([ID1]);
    expect(result.answers).toEqual([null]);
  });
});

describe("planPracticeEdit: nuevos y borrados (CA-12)", () => {
  it("CA-12: un ejercicio sin id es nuevo y queda sin responder", () => {
    const a = existing(ID1);
    const result = plan(planPracticeEdit("test", [a], [same(a), fresh()]));
    expect(result.inserts).toHaveLength(1);
    expect(result.inserts[0]).toMatchObject({ position: 1, question: "Nuevo", options: ["x", "y"], correct_option: 0, solution: "Sol" });
    expect(result.updates.map((u) => u.id)).toEqual([ID1]);
    expect(result.answers).toEqual([false, null]);
  });

  it("CA-12: un ejercicio de la tanda que no aparece en la lista se borra", () => {
    const [a, b, c] = [existing(ID1), existing(ID2), existing(ID3)];
    const result = plan(planPracticeEdit("test", [a, b, c], [same(a), same(c)]));
    expect(result.deletes).toEqual([ID2]);
    expect(result.updates.map((u) => u.id)).toEqual([ID1, ID3]);
    expect(result.answers).toHaveLength(2);
  });

  it("CA-12: sin ningún id, todo es nuevo y todo lo anterior se borra", () => {
    const [a, b] = [existing(ID1), existing(ID2)];
    const result = plan(planPracticeEdit("test", [a, b], [fresh(), fresh({ enunciado: "Otro nuevo" })]));
    expect(result.inserts).toHaveLength(2);
    expect(result.updates).toEqual([]);
    expect([...result.deletes].sort()).toEqual([ID1, ID2]);
    expect(result.answers).toEqual([null, null]);
  });

  it("CA-12: `position` sigue el orden de la lista nueva y `answers` cuadra con él", () => {
    const [a, b, c] = [existing(ID1, { chosen_option: 0, correct: true }), existing(ID2), existing(ID3, { chosen_option: null, correct: null })];
    const result = plan(planPracticeEdit("test", [a, b, c], [same(c), fresh(), same(a), same(b, { enunciado: "Cambiado" })]));
    const positions = new Map(result.updates.map((u) => [u.id, u.fields.position]));
    expect(positions.get(ID3)).toBe(0);
    expect(positions.get(ID1)).toBe(2);
    expect(positions.get(ID2)).toBe(3);
    expect(result.inserts[0].position).toBe(1);
    expect(result.resets).toEqual([ID2]);
    // c sin responder, nuevo sin responder, a acertado y b con la respuesta borrada.
    expect(result.answers).toEqual([null, null, true, null]);
  });
});

describe("planPracticeEdit: ids que no valen (CA-12)", () => {
  it("CA-12: un id que no es de esta tanda da error", () => {
    const a = existing(ID1);
    const result = planPracticeEdit("test", [a], [same(a), same(existing(FOREIGN))]);
    expect(result).toEqual({ error: "El ejercicio 2 lleva un id que no es de esta tanda" });
  });

  it("CA-12: un id repetido da error", () => {
    const a = existing(ID1);
    const result = planPracticeEdit("test", [a, existing(ID2)], [same(a), same(a)]);
    expect(result).toEqual({ error: "El ejercicio 2 repite el id de otro ejercicio" });
  });
});

describe("planPracticeEdit: la modalidad manda (CA-13)", () => {
  it("CA-13: en test, un ejercicio sin opciones da error", () => {
    const a = existing(ID1);
    const result = planPracticeEdit("test", [a], [same(a), { enunciado: "Sin opciones", solucion: "x" }]);
    expect(result).toEqual({ error: "El ejercicio 2 es de test: necesita opciones y el índice de la correcta" });
  });

  it("CA-13: en test, una correcta fuera de rango da error", () => {
    const a = existing(ID1);
    const result = planPracticeEdit("test", [a], [same(a, { correcta: 3 })]);
    expect(result).toEqual({ error: "El ejercicio 1 es de test: necesita opciones y el índice de la correcta" });
  });

  it("CA-13: en desarrollo, las opciones y la correcta que lleguen se ignoran", () => {
    const a = existing(ID1, { options: null, correct_option: null, chosen_option: null, correct: true });
    const result = plan(
      planPracticeEdit(
        "desarrollo",
        [a],
        [{ id: ID1, enunciado: a.question, opciones: ["a", "b"], correcta: 1, resultado: "42", solucion: "Pasos" }],
      ),
    );
    expect(result.updates[0].fields).toMatchObject({ options: null, correct_option: null, answer: "42" });
    // Mismo enunciado y, sin opciones en desarrollo, nada cambia: la respuesta se conserva.
    expect(result.resets).toEqual([]);
    expect(result.answers).toEqual([true]);
  });

  it("CA-13: en desarrollo, un ejercicio nuevo no necesita opciones", () => {
    const result = plan(planPracticeEdit("desarrollo", [], [{ enunciado: "Calcula", resultado: "4", solucion: "Pasos" }]));
    expect(result.inserts).toHaveLength(1);
    expect(result.inserts[0]).toMatchObject({ options: null, correct_option: null, answer: "4" });
  });
});

describe("el esquema de la edición (CA-12)", () => {
  it("CA-12: el id de un ejercicio es opcional y tiene que ser uuid", () => {
    const item = { enunciado: "¿?", opciones: ["a", "b"], correcta: 0, solucion: "a" };
    expect(PracticeEditInput.safeParse({ ejercicios: [item] }).success).toBe(true);
    expect(PracticeEditInput.safeParse({ ejercicios: [{ ...item, id: ID1 }] }).success).toBe(true);
    expect(PracticeEditInput.safeParse({ ejercicios: [{ ...item, id: "1" }] }).success).toBe(false);
  });

  it("CA-12: la lista, si viene, tiene de 1 a 15 ejercicios", () => {
    const item = { enunciado: "¿?", opciones: ["a", "b"], correcta: 0, solucion: "a" };
    expect(PracticeEditInput.safeParse({ ejercicios: [] }).success).toBe(false);
    expect(PracticeEditInput.safeParse({ ejercicios: Array.from({ length: 15 }, () => item) }).success).toBe(true);
    expect(PracticeEditInput.safeParse({ ejercicios: Array.from({ length: 16 }, () => item) }).success).toBe(false);
  });

  it("CA-12: el título, si viene, no puede estar vacío; sin título ni ejercicios el esquema lo admite", () => {
    expect(PracticeEditInput.safeParse({ titulo: "" }).success).toBe(false);
    expect(PracticeEditInput.parse({ titulo: "  Nuevo  " }).titulo).toBe("Nuevo");
    expect(PracticeEditInput.safeParse({}).success).toBe(true);
  });
});

describe("editOutcome (CA-14)", () => {
  it("CA-14: una tanda sin terminar sigue abierta, tenga lo que tenga", () => {
    expect(editOutcome([true, false], false)).toEqual({ kind: "abierta" });
    expect(editOutcome([null, null], false)).toEqual({ kind: "abierta" });
  });

  it("CA-14: terminada y con todo respondido, sigue terminada con su nota nueva", () => {
    expect(editOutcome([true, true, true, true, false], true)).toEqual({ kind: "terminada", correct: 4, total: 5 });
    expect(editOutcome([false, false], true)).toEqual({ kind: "terminada", correct: 0, total: 2 });
  });

  it("CA-14: terminada pero con algo sin responder, se reabre", () => {
    expect(editOutcome([true, null], true)).toEqual({ kind: "reabierta" });
    expect(editOutcome([null], true)).toEqual({ kind: "reabierta" });
  });
});

describe("varios ejercicios a la vez (CA-12)", () => {
  it("CA-12: cada fila de la tabla de la spec se aplica a su ejercicio", () => {
    const [i1, i2, i3, i4] = [
      existing(ID1, { chosen_option: 0, correct: true }),
      existing(ID2, { chosen_option: 1, correct: false }),
      existing(ID3, { chosen_option: 2, correct: false }),
      existing(ID4),
    ];
    const result = plan(
      planPracticeEdit("test", [i1, i2, i3, i4], [same(i1, { pista: "Otra" }), same(i2, { correcta: 1 }), same(i3, { enunciado: "Distinto" }), fresh()]),
    );
    expect(result.updates.map((u) => u.id)).toEqual([ID1, ID2, ID3]);
    expect(result.resets).toEqual([ID3]);
    expect(result.inserts).toHaveLength(1);
    expect(result.deletes).toEqual([ID4]);
    expect(result.answers).toEqual([true, true, null, null]);
  });
});

// ─── Spec 019: editar un examen ────────────────────────────────────
// La regla de no reabrir un examen y de rechazar uno corregido se prueba en integración (CA-14): aquí, lo puro.

describe("planPracticeEdit con un examen (spec 019, CA-2, CA-14)", () => {
  const EXAMEN = "examen" as PracticeMode;
  /** Un ejercicio de examen: sin opciones y sin respuesta (el examen se hace en papel). */
  const exam = (id: string, over: Partial<ExistingItem> = {}): ExistingItem => ({
    id,
    question: `Enunciado ${id.slice(0, 2)}`,
    options: null,
    correct_option: null,
    chosen_option: null,
    correct: null,
    ...over,
  });
  const keep = (item: ExistingItem, over: Record<string, unknown> = {}) => ({ id: item.id, enunciado: item.question, solucion: "Criterios", ...over });

  it("CA-14: cambiar la pista o los criterios conserva el ejercicio, sin opciones ni respuesta", () => {
    const a = exam(ID1);
    const result = plan(planPracticeEdit(EXAMEN, [a], [keep(a, { pista: "Nueva pista", solucion: "Criterios nuevos" })]));
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0].fields).toMatchObject({
      position: 0,
      question: a.question,
      options: null,
      correct_option: null,
      answer: null,
      hint: "Nueva pista",
      solution: "Criterios nuevos",
    });
    expect(result.resets).toEqual([]);
    expect(result.inserts).toEqual([]);
    expect(result.deletes).toEqual([]);
    expect(result.answers).toEqual([null]);
  });

  it("CA-14: un ejercicio nuevo y otro borrado se planifican como en las demás modalidades", () => {
    const [a, b] = [exam(ID1), exam(ID2)];
    const result = plan(planPracticeEdit(EXAMEN, [a, b], [keep(a), { enunciado: "Uno nuevo", solucion: "Sus criterios" }]));
    expect(result.inserts).toHaveLength(1);
    expect(result.inserts[0]).toMatchObject({ position: 1, question: "Uno nuevo", options: null, solution: "Sus criterios" });
    expect(result.deletes).toEqual([ID2]);
  });

  it("CA-2: un ejercicio de examen con opciones o sin criterios da error y no hay plan", () => {
    const a = exam(ID1);
    expect(planPracticeEdit(EXAMEN, [a], [keep(a, { opciones: ["x", "y"], correcta: 0 })])).toEqual({
      error: expect.stringMatching(/^El ejercicio 1 /),
    });
    expect(planPracticeEdit(EXAMEN, [a], [keep(a, { solucion: "" })])).toEqual({ error: expect.stringMatching(/^El ejercicio 1 /) });
  });
});
