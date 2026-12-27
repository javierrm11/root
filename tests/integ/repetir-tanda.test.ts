// Fix «repetir una tanda ya hecha» (specs/fixes/2026-12-09-repetir-tanda.md): duplicatePractice copia
// una tanda con los mismos ejercicios y sin respuestas, deja la original intacta, pone el título
// «<título> · otra vez» y no deja repetir la tanda de otra cuenta.
// `repeatPractice` (Server Action) envuelve a `duplicatePractice`; se prueba aquí la función interna
// porque la acción puede acabar en redirect.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { duplicatePractice } from "@/features/estudios/practice";
import { requireUser } from "@/lib/supabase/server";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("repetir-a"), createTestUser("repetir-b")]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const ANSWERED_AT = "2026-12-01T10:00:00+00:00";
const FINISHED_AT = "2026-12-01T11:00:00+00:00";
const SUFFIX = " · otra vez";
const tag = () => randomUUID().slice(0, 8);

/** Repite la tanda como el usuario (la misma sesión sin cookies que usan el MCP y el cron). */
const duplicate = (user: TestUser, setId: string) =>
  runAsUser(user.email, async () => {
    const { supabase } = await requireUser();
    return duplicatePractice(supabase, setId);
  });

async function newType(user: TestUser) {
  const id = tag();
  const { data: subject, error: e1 } = await user.db.from("subjects").insert({ name: `Asignatura ${id}` }).select("id").single();
  if (e1) throw e1;
  const { data: topic, error: e2 } = await user.db.from("topics").insert({ subject_id: subject.id, title: `Tema ${id}` }).select("id").single();
  if (e2) throw e2;
  const { data: type, error: e3 } = await user.db.from("exercise_types").insert({ topic_id: topic.id, name: `Tipo ${id}` }).select("id").single();
  if (e3) throw e3;
  return type.id as string;
}

type SeedItem = {
  q: string;
  options?: string[] | null;
  correct_option?: number | null;
  answer?: string | null;
  hint?: string | null;
  solution?: string;
  chosen?: number | null;
  correct?: boolean | null;
};

/** Una tanda con sus ejercicios, tal como los dejaría la app (los respondidos llevan `answered_at`). */
async function seedSet(
  user: TestUser,
  typeId: string,
  opts: { mode?: "test" | "desarrollo"; title?: string | null; items: SeedItem[]; finished?: { correct: number; total: number }; created_at?: string },
) {
  const { data: set, error } = await user.db
    .from("practice_sets")
    .insert({
      exercise_type_id: typeId,
      mode: opts.mode ?? "test",
      title: opts.title ?? null,
      finished_at: opts.finished ? FINISHED_AT : null,
      correct: opts.finished?.correct ?? null,
      total: opts.finished?.total ?? null,
      ...(opts.created_at && { created_at: opts.created_at }),
    })
    .select("id")
    .single();
  if (error) throw error;
  const { data: rows, error: itemsError } = await user.db
    .from("practice_items")
    .insert(
      opts.items.map((item, position) => ({
        set_id: set.id,
        position,
        question: item.q,
        options: item.options === undefined ? ["a", "b", "c"] : item.options,
        correct_option: item.correct_option === undefined ? 1 : item.correct_option,
        answer: item.answer ?? null,
        hint: item.hint ?? null,
        solution: item.solution ?? `Solución de ${item.q}`,
        chosen_option: item.chosen ?? null,
        correct: item.correct ?? null,
        answered_at: item.correct === undefined || item.correct === null ? null : ANSWERED_AT,
      })),
    )
    .select("id, position");
  if (itemsError) throw itemsError;
  const ids = (rows ?? []).sort((x, y) => x.position - y.position).map((r) => r.id as string);
  return { id: set.id as string, items: ids };
}

const readSet = async (user: TestUser, setId: string) =>
  (await user.db.from("practice_sets").select("id, exercise_type_id, mode, title, finished_at, correct, total").eq("id", setId).single()).data!;
const readItems = async (user: TestUser, setId: string) =>
  ((await user.db.from("practice_items").select("*").eq("set_id", setId).order("position")).data ?? []) as Array<Record<string, unknown>>;
const snapshot = async (user: TestUser, setId: string) => ({ set: await readSet(user, setId), items: await readItems(user, setId) });
const setCount = async (user: TestUser) => (await user.db.from("practice_sets").select("id", { count: "exact", head: true })).count;
const itemCount = async (user: TestUser) => (await user.db.from("practice_items").select("id", { count: "exact", head: true })).count;

const TEST_ITEMS: SeedItem[] = [
  { q: "Bien", options: ["a", "b", "c"], correct_option: 1, hint: "Piensa en b", chosen: 1, correct: true },
  { q: "Mal", options: ["x", "y"], correct_option: 0, chosen: 1, correct: false },
  { q: "Sin responder", options: ["p", "q", "r", "s"], correct_option: 3 },
];

describe("repetir tanda: la copia (criterio 1)", () => {
  it("criterio 1: crea una tanda nueva del mismo tipo y modalidad, con los mismos ejercicios en orden y sin responder", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, { title: `Test ${tag()}`, items: TEST_ITEMS, finished: { correct: 1, total: 3 } });

    const id = await duplicate(a, original.id);

    expect(id).not.toBe(original.id);
    expect(await readSet(a, id)).toMatchObject({
      id,
      exercise_type_id: typeId,
      mode: "test",
      finished_at: null,
      correct: null,
      total: null,
    });

    const copy = await readItems(a, id);
    expect(copy.map((r) => r.position)).toEqual([0, 1, 2]);
    expect(copy.map((r) => r.question)).toEqual(["Bien", "Mal", "Sin responder"]);
    expect(copy.map((r) => r.options)).toEqual([["a", "b", "c"], ["x", "y"], ["p", "q", "r", "s"]]);
    expect(copy.map((r) => r.correct_option)).toEqual([1, 0, 3]);
    expect(copy.map((r) => r.hint)).toEqual(["Piensa en b", null, null]);
    expect(copy.map((r) => r.solution)).toEqual(["Solución de Bien", "Solución de Mal", "Solución de Sin responder"]);
    // Ejercicios nuevos (no se comparten filas con la original) y todos sin responder.
    expect(copy.every((r) => r.set_id === id)).toBe(true);
    expect(copy.map((r) => r.id)).not.toEqual(expect.arrayContaining(original.items));
    for (const row of copy) {
      expect(row).toMatchObject({ chosen_option: null, correct: null, answered_at: null });
    }
  });

  it("criterio 1: en desarrollo conserva el resultado y la solución, sin opciones, y sin respuestas", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, {
      mode: "desarrollo",
      title: `Desarrollo ${tag()}`,
      items: [
        { q: "Calcula", options: null, correct_option: null, answer: "42", hint: "Suma", correct: true },
        { q: "Demuestra", options: null, correct_option: null, answer: null, correct: false },
      ],
      finished: { correct: 1, total: 2 },
    });

    const id = await duplicate(a, original.id);

    expect(await readSet(a, id)).toMatchObject({ mode: "desarrollo", exercise_type_id: typeId, finished_at: null, correct: null, total: null });
    const copy = await readItems(a, id);
    expect(copy.map((r) => r.question)).toEqual(["Calcula", "Demuestra"]);
    expect(copy.map((r) => r.answer)).toEqual(["42", null]);
    expect(copy.map((r) => r.hint)).toEqual(["Suma", null]);
    expect(copy.map((r) => r.solution)).toEqual(["Solución de Calcula", "Solución de Demuestra"]);
    for (const row of copy) {
      expect(row).toMatchObject({ options: null, correct_option: null, chosen_option: null, correct: null, answered_at: null });
    }
  });

  it("criterio 1: se puede repetir una repetición (y una tanda sin terminar)", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, { title: `Base ${tag()}`, items: TEST_ITEMS, finished: { correct: 1, total: 3 } });

    const first = await duplicate(a, original.id);
    const second = await duplicate(a, first);

    expect(new Set([original.id, first, second]).size).toBe(3);
    expect((await readItems(a, second)).map((r) => r.question)).toEqual(["Bien", "Mal", "Sin responder"]);
    expect(await readSet(a, second)).toMatchObject({ finished_at: null, correct: null, total: null });
  });
});

describe("repetir tanda: la original (criterio 2)", () => {
  it("criterio 2: la original queda exactamente igual (respuestas, nota y fecha de fin)", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, { title: `Intacta ${tag()}`, items: TEST_ITEMS, finished: { correct: 1, total: 3 } });
    const before = await snapshot(a, original.id);
    expect(before.set).toMatchObject({ correct: 1, total: 3 });
    expect(before.items[0]).toMatchObject({ chosen_option: 1, correct: true });

    await duplicate(a, original.id);

    expect(await snapshot(a, original.id)).toEqual(before);
  });
});

describe("repetir tanda: el título (criterio 3)", () => {
  it("criterio 3: «<título> · otra vez»", async () => {
    const typeId = await newType(a);
    const title = `Test de Kruskal ${tag()}`;
    const original = await seedSet(a, typeId, { title, items: TEST_ITEMS });
    expect((await readSet(a, await duplicate(a, original.id))).title).toBe(`${title}${SUFFIX}`);
  });

  it("criterio 3: sin título, «Tanda N · otra vez» con el N de la original dentro de su tipo", async () => {
    const typeId = await newType(a);
    await seedSet(a, typeId, { items: [{ q: "P1" }], created_at: "2026-11-01T10:00:00+00:00" });
    const second = await seedSet(a, typeId, { items: [{ q: "P2" }], created_at: "2026-11-02T10:00:00+00:00" });

    expect((await readSet(a, await duplicate(a, second.id))).title).toBe(`Tanda 2${SUFFIX}`);
  });

  it("criterio 3: repetir una repetición añade otro «· otra vez»", async () => {
    const typeId = await newType(a);
    const title = `Doble ${tag()}`;
    const original = await seedSet(a, typeId, { title, items: TEST_ITEMS });
    const first = await duplicate(a, original.id);
    expect((await readSet(a, await duplicate(a, first))).title).toBe(`${title}${SUFFIX}${SUFFIX}`);
  });

  it("criterio 3: con un título de 120 letras el de la copia no pasa de 120 y acaba en «· otra vez»", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, { title: "L".repeat(120), items: [{ q: "P" }] });

    const copy = await readSet(a, await duplicate(a, original.id));

    expect(copy.title).not.toBeNull();
    expect(copy.title!.length).toBeLessThanOrEqual(120);
    expect(copy.title!.endsWith(SUFFIX)).toBe(true);
    expect(copy.title!.startsWith("L".repeat(50))).toBe(true);
  });
});

describe("repetir tanda: cuentas separadas (criterio 4)", () => {
  it("criterio 4: B no puede repetir la tanda de A: «Tanda no encontrada» y no se crea nada", async () => {
    const typeId = await newType(a);
    const original = await seedSet(a, typeId, { title: `Privada ${tag()}`, items: TEST_ITEMS, finished: { correct: 1, total: 3 } });
    const before = await snapshot(a, original.id);
    const counts = { aSets: await setCount(a), aItems: await itemCount(a), bSets: await setCount(b), bItems: await itemCount(b) };

    await expect(duplicate(b, original.id)).rejects.toThrow("Tanda no encontrada");

    expect({ aSets: await setCount(a), aItems: await itemCount(a), bSets: await setCount(b), bItems: await itemCount(b) }).toEqual(counts);
    expect(await snapshot(a, original.id)).toEqual(before);
  });

  it("criterio 4: una tanda que no existe da «Tanda no encontrada» y no se crea nada", async () => {
    const count = await setCount(a);
    await expect(duplicate(a, randomUUID())).rejects.toThrow("Tanda no encontrada");
    expect(await setCount(a)).toBe(count);
  });
});

// ─── Spec 019: repetir un examen ────────────────────────────────────

describe("repetir tanda: un examen corregido (spec 019, CA-15)", () => {
  /** Un examen terminado y corregido, con criterios y comentarios, tal como lo dejaría guardar_correccion_practica. */
  async function seedGradedExam(user: TestUser, typeId: string, title: string) {
    const { data: set, error } = await user.db
      .from("practice_sets")
      .insert({
        exercise_type_id: typeId,
        mode: "examen",
        title,
        finished_at: FINISHED_AT,
        total: 2,
        score: 7.5,
        feedback: "Buen examen, falta justificar.",
        corrected_at: FINISHED_AT,
      })
      .select("id")
      .single();
    if (error) throw error;
    const { error: itemsError } = await user.db.from("practice_items").insert([
      { set_id: set.id, position: 0, question: "Calcula el árbol", hint: "Ordena las aristas", solution: "Criterios del profesor 1", feedback: "Bien ordenado" },
      { set_id: set.id, position: 1, question: "Demuestra Kruskal", hint: null, solution: "Criterios del profesor 2", feedback: "Falta el corte" },
    ]);
    if (itemsError) throw itemsError;
    return set.id as string;
  }
  const readExam = async (user: TestUser, setId: string) =>
    (await user.db.from("practice_sets").select("mode, title, finished_at, correct, total, score, feedback, corrected_at").eq("id", setId).single()).data!;

  it("CA-15: crea otra tanda de examen con el mismo título («· otra vez») y ejercicios, sin nota, comentarios ni finished_at", async () => {
    const typeId = await newType(a);
    const title = `Examen de Kruskal ${tag()}`;
    const original = await seedGradedExam(a, typeId, title);

    const id = await duplicate(a, original);

    expect(id).not.toBe(original);
    expect(await readExam(a, id)).toEqual({
      mode: "examen",
      title: `${title}${SUFFIX}`,
      finished_at: null,
      correct: null,
      total: null,
      score: null,
      feedback: null,
      corrected_at: null,
    });
    const copy = await readItems(a, id);
    expect(copy.map((r) => r.position)).toEqual([0, 1]);
    expect(copy.map((r) => r.question)).toEqual(["Calcula el árbol", "Demuestra Kruskal"]);
    expect(copy.map((r) => r.hint)).toEqual(["Ordena las aristas", null]);
    expect(copy.map((r) => r.solution)).toEqual(["Criterios del profesor 1", "Criterios del profesor 2"]);
    for (const row of copy) {
      expect(row).toMatchObject({ options: null, correct_option: null, answer: null, chosen_option: null, correct: null, answered_at: null, feedback: null });
      expect(row.set_id).toBe(id);
    }
  });

  it("CA-15: la original conserva su nota, sus comentarios y su fecha de fin", async () => {
    const typeId = await newType(a);
    const original = await seedGradedExam(a, typeId, `Intacto ${tag()}`);
    const before = await snapshot(a, original);
    await duplicate(a, original);
    expect(await snapshot(a, original)).toEqual(before);
    expect(Number((await readExam(a, original)).score)).toBe(7.5);
  });

  it("CA-15: B no puede repetir el examen de A", async () => {
    const typeId = await newType(a);
    const original = await seedGradedExam(a, typeId, `Privado ${tag()}`);
    const count = await setCount(b);
    await expect(duplicate(b, original)).rejects.toThrow("Tanda no encontrada");
    expect(await setCount(b)).toBe(count);
  });
});
