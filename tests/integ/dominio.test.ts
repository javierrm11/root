// Dominio automático (spec 010): se recalcula al leer, se fija a mano y vuelve a automático,
// todas las lecturas usan el dominio efectivo, y la migración marca «a mano» los temas viejos.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setFlag } from "@/features/common/actions";
import { answerPracticeItem, cycleFileStatus, finishPractice, resetMastery, setMastery } from "@/features/estudios/actions";
import { startAdvice, type MasteryBreakdown } from "@/features/estudios/logic";
import { getExamsView, getPriorityTopics, getSubjectDetail, getSubjectsOverview } from "@/features/estudios/queries";
import { getGoals } from "@/features/objetivos/queries";
import { addDays, todayISO } from "@/lib/dates";
import { runAsUser } from "@/lib/supabase/owner";
import { withPg } from "../support/db";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let user: TestUser;
beforeAll(async () => {
  user = await createTestUser("dominio");
});
afterAll(async () => {
  await deleteTestUser(user);
});

const as = <T>(fn: () => Promise<T>) => runAsUser(user.email, fn);

/** Lo que el plan fija que devuelve cada tema de getSubjectDetail (además de los campos de Topic). */
type MasteryRead = { mastery: number; masteryAuto: boolean; masteryComputed: number; masteryBreakdown: MasteryBreakdown };

async function insert<T = { id: string }>(table: string, fields: Record<string, unknown>) {
  const { data, error } = await user.db.from(table).insert(fields).select().single();
  if (error) throw new Error(`No se pudo crear ${table}: ${error.message}`);
  return data as T & { id: string };
}

const subject = (name = "Asignatura") => insert("subjects", { name });
const topic = (subjectId: string, fields: Record<string, unknown> = {}) => insert("topics", { subject_id: subjectId, title: "Tema", ...fields });
const contents = async (topicId: string, done: number, total: number) => {
  const ids: string[] = [];
  for (let i = 0; i < total; i++) ids.push((await insert("topic_contents", { topic_id: topicId, title: `C${i}`, done: i < done, position: i })).id);
  return ids;
};
const boletin = (subjectId: string, topicId: string, status: string) =>
  insert("study_files", { subject_id: subjectId, topic_id: topicId, kind: "boletin", status, name: "b.pdf", storage_path: `x/${randomUUID()}.pdf` });

/** El tema tal como lo devuelve la ficha de la asignatura. */
async function read(subjectId: string, topicId: string) {
  const detail = await as(() => getSubjectDetail(subjectId));
  const found = detail.topics.find((t) => t.id === topicId);
  expect(found, "el tema sale en getSubjectDetail").toBeDefined();
  return found as typeof found & MasteryRead;
}

describe("se recalcula al leer (CA-3)", () => {
  it("CA-3: terminar una tanda, marcar un contenido y pasar un boletín a hecho cambian el dominio sin más acciones", async () => {
    const s = await subject();
    const t = await topic(s.id);
    const type = await insert("exercise_types", { topic_id: t.id, name: "Tipo" });
    const set = await insert("practice_sets", { exercise_type_id: type.id, mode: "test" });
    const items: string[] = [];
    for (let position = 0; position < 5; position++) {
      items.push(
        (await insert("practice_items", { set_id: set.id, position, question: `P${position}`, options: ["a", "b"], correct_option: 1, solution: "b" })).id,
      );
    }
    const [content] = await contents(t.id, 0, 1);
    const file = await boletin(s.id, t.id, "pendiente");

    // Sin tipos dominados, sin tanda terminada, nada marcado y el boletín pendiente.
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 0, masteryAuto: true, masteryComputed: 0 });

    // 4 de 5 bien: tipo dominado (1·3) y tanda 0,8 (0,8·3) → round(5 × 5,4 / 10) = round(2,7) = 3.
    for (const [i, id] of items.entries()) expect(await as(() => answerPracticeItem(id, i < 4 ? 1 : 0, i < 4))).toBeUndefined();
    expect(await as(() => finishPractice(set.id))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 3, masteryAuto: true, masteryComputed: 3 });

    // + contenido 1/1 (1·2) → round(5 × 7,4 / 10) = round(3,7) = 4.
    expect(await as(() => setFlag("topic_contents", content, true))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 4, masteryComputed: 4 });

    // Boletín pendiente → en curso (½·2 → 4,2 = 4) → hecho (1·2) → round(5 × 9,4 / 10) = round(4,7) = 5.
    expect(await as(() => cycleFileStatus(file.id, "pendiente"))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 4, masteryComputed: 4 });
    expect(await as(() => cycleFileStatus(file.id, "en_curso"))).toBeUndefined();
    const last = await read(s.id, t.id);
    expect(last).toMatchObject({ mastery: 5, masteryAuto: true, masteryComputed: 5 });
    expect(last.masteryBreakdown).toEqual({
      types: { dominated: 1, total: 1 },
      sets: expect.closeTo(0.8, 5),
      contents: { done: 1, total: 1 },
      files: { done: 1, inProgress: 0, total: 1 },
    });
  });
});

describe("a mano y vuelta a automático (CA-4)", () => {
  it("CA-4: setMastery lo deja a mano aunque cambien sus señales; resetMastery lo devuelve al calculado", async () => {
    const s = await subject();
    const t = await topic(s.id);
    const ids = await contents(t.id, 1, 5); // calculado: round(5 × 1/5) = 1
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 1, masteryAuto: true, masteryComputed: 1 });

    expect(await as(() => setMastery(t.id, 4))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 4, masteryAuto: false, masteryComputed: 1 });
    expect((await user.db.from("topics").select("*").eq("id", t.id).single()).data).toMatchObject({ mastery_manual: true });

    // Cambian las señales: el calculado sube a 3, el efectivo sigue en 4.
    for (const id of ids.slice(1, 3)) await as(() => setFlag("topic_contents", id, true));
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 4, masteryAuto: false, masteryComputed: 3 });

    // Fijarlo al mismo valor que el calculado no lo vuelve automático (D-029).
    expect(await as(() => setMastery(t.id, 3))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 3, masteryAuto: false });

    expect(await as(() => resetMastery(t.id))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 3, masteryAuto: true, masteryComputed: 3 });
    expect((await user.db.from("topics").select("*").eq("id", t.id).single()).data).toMatchObject({ mastery_manual: false });
  });
});

describe("todas las lecturas usan el dominio efectivo (CA-5)", () => {
  it("CA-5: Toca estudiar, el % de la asignatura, Cuándo empezar y el objetivo usan el efectivo (a mano 5; al volver a automático, el calculado 1)", async () => {
    const today = todayISO();
    const s = await subject("Con examen");
    const t = await topic(s.id);
    await contents(t.id, 1, 5); // calculado 1
    const exam = await insert("exams", { subject_id: s.id, exam_date: addDays(today, 10), kind: "final" });
    const goal = await insert("goals", {
      title: "Dominar",
      metric: "subject_mastery",
      ref_id: s.id,
      target: 100,
      start_date: today,
      end_date: addDays(today, 30),
    });

    const readAll = async () => {
      const [priority, overview, exams, goals] = await Promise.all([
        as(() => getPriorityTopics(10)),
        as(() => getSubjectsOverview()),
        as(() => getExamsView()),
        as(() => getGoals()),
      ]);
      const upcoming = exams.upcoming.find((e) => e.id === exam.id)!;
      return {
        priority: priority.find((p) => p.id === t.id) ?? null,
        pct: overview.subjects.find((x) => x.id === s.id)!.pct,
        masteries: upcoming.masteries,
        advice: startAdvice(exams.today, upcoming.exam_date, upcoming.masteries),
        goal: goals.goals.find((g) => g.id === goal.id)!.value,
      };
    };

    expect(await as(() => setMastery(t.id, 5))).toBeUndefined();
    expect(await read(s.id, t.id)).toMatchObject({ mastery: 5, masteryAuto: false, masteryComputed: 1 });
    expect(await readAll()).toEqual({ priority: null, pct: 100, masteries: [5], advice: "Lo tienes dominado: solo repasa", goal: 100 });

    // De vuelta a automático, la columna mastery sigue guardando el 5 manual: nadie debe leerla a pelo.
    expect(await as(() => resetMastery(t.id))).toBeUndefined();
    const auto = await readAll();
    expect(auto).toMatchObject({ pct: 20, masteries: [1], goal: 20 });
    expect(auto.priority).toMatchObject({ mastery: 1, examDays: 10 });
    expect(auto.advice).not.toBe("Lo tienes dominado: solo repasa");
  });
});

describe("migración de los temas que ya existen (CA-8)", () => {
  it("CA-8: a mano solo los que no tienen señales y tienen dominio > 0; el efectivo de cada uno es el esperado", async () => {
    const s = await subject("Migración");
    const sinSenales0 = await topic(s.id, { title: "Sin señales, 0", mastery: 0 });
    const sinSenales3 = await topic(s.id, { title: "Sin señales, 3", mastery: 3 });
    const soloTeoria2 = await topic(s.id, { title: "Solo un PDF de teoría, 2", mastery: 2 });
    const conContenidos1 = await topic(s.id, { title: "Con contenidos, 1", mastery: 1 });
    const conBoletin4 = await topic(s.id, { title: "Con un boletín, 4", mastery: 4 });
    const conTipos2 = await topic(s.id, { title: "Con un tipo, 2", mastery: 2 });

    await insert("study_files", { subject_id: s.id, topic_id: soloTeoria2.id, kind: "teoria", name: "t.pdf", storage_path: `x/${randomUUID()}.pdf` });
    await contents(conContenidos1.id, 3, 5); // calculado 3
    await boletin(s.id, conBoletin4.id, "hecho"); // calculado 5
    await insert("exercise_types", { topic_id: conTipos2.id, name: "Tipo" }); // pendiente y sin tandas: calculado 0

    const all = [sinSenales0, sinSenales3, soloTeoria2, conContenidos1, conBoletin4, conTipos2].map((t) => t.id);
    // Como si fueran del esquema anterior (todos en automático, que es el valor por defecto), y se pasa la migración.
    await withPg(async (c) => {
      await c.query("update public.topics set mastery_manual = false where id = any($1::uuid[])", [all]);
      await c.query("select private.backfill_mastery_manual($1::uuid[])", [all]);
    });

    const manual = await withPg(async (c) => {
      const { rows } = await c.query<{ id: string; mastery_manual: boolean }>("select id, mastery_manual from public.topics where id = any($1::uuid[])", [all]);
      return new Map(rows.map((r) => [r.id, r.mastery_manual]));
    });
    expect(Object.fromEntries(all.map((id) => [id, manual.get(id)]))).toEqual({
      [sinSenales0.id]: false,
      [sinSenales3.id]: true,
      [soloTeoria2.id]: true,
      [conContenidos1.id]: false,
      [conBoletin4.id]: false,
      [conTipos2.id]: false,
    });

    const effective = async (id: string) => (await read(s.id, id)).mastery;
    expect(await effective(sinSenales0.id)).toBe(0);
    expect(await effective(sinSenales3.id)).toBe(3);
    expect(await effective(soloTeoria2.id)).toBe(2);
    expect(await effective(conContenidos1.id)).toBe(3);
    expect(await effective(conBoletin4.id)).toBe(5);
    expect(await effective(conTipos2.id)).toBe(0);
  });
});

// ─── Spec 019: un examen en el dominio del tema ─────────────────────

describe("exámenes en el dominio del tema (spec 019, CA-12)", () => {
  /** Un tema con un tipo (por defecto «practicando», así no cuenta como dominado) y lo que se le pase como tandas. */
  async function withSets(sets: Array<Record<string, unknown>>, status = "practicando") {
    const s = await subject("Con exámenes");
    const t = await topic(s.id);
    const type = await insert("exercise_types", { topic_id: t.id, name: "Tipo", status });
    for (const set of sets) await insert("practice_sets", { exercise_type_id: type.id, ...set });
    return { s, t };
  }
  const exam = (finishedAt: string, score: number | null) => ({
    mode: "examen",
    finished_at: finishedAt,
    total: 3,
    correct: null,
    score,
    corrected_at: score === null ? null : finishedAt,
  });
  const test = (finishedAt: string, correct: number, total: number) => ({ mode: "test", finished_at: finishedAt, correct, total });

  it("CA-12: un examen sin corregir no cuenta: el tipo sin tanda vale 0 y el dominio es 0", async () => {
    const { s, t } = await withSets([exam("2026-11-25T10:00:00+00:00", null)]);
    const result = await read(s.id, t.id);
    expect(result).toMatchObject({ mastery: 0, masteryAuto: true, masteryComputed: 0 });
    expect(result.masteryBreakdown).toMatchObject({ types: { dominated: 0, total: 1 }, sets: 0 });
  });

  it("CA-12: el mismo examen corregido a 9 aporta 0,9 como señal de tandas", async () => {
    const { s, t } = await withSets([exam("2026-11-25T10:00:00+00:00", 9)]);
    const result = await read(s.id, t.id);
    // (0·3 + 0,9·3) / 6 · 5 = 2,25 → 2
    expect(result).toMatchObject({ mastery: 2, masteryComputed: 2 });
    expect(result.masteryBreakdown.sets).toBeCloseTo(0.9, 5);
  });

  it("CA-12: un examen sin corregir más reciente no tapa a la última tanda terminada de otra modalidad", async () => {
    const { s, t } = await withSets([test("2026-11-20T10:00:00+00:00", 4, 5), exam("2026-11-25T10:00:00+00:00", null)]);
    const result = await read(s.id, t.id);
    expect(result.masteryBreakdown.sets).toBeCloseTo(0.8, 5);
  });

  it("CA-12: un examen corregido más reciente que un test pasa a ser la señal; uno más antiguo, no", async () => {
    const newer = await withSets([test("2026-11-20T10:00:00+00:00", 4, 5), exam("2026-11-25T10:00:00+00:00", 9)]);
    expect((await read(newer.s.id, newer.t.id)).masteryBreakdown.sets).toBeCloseTo(0.9, 5);

    const older = await withSets([exam("2026-11-20T10:00:00+00:00", 9), test("2026-11-25T10:00:00+00:00", 4, 5)]);
    expect((await read(older.s.id, older.t.id)).masteryBreakdown.sets).toBeCloseTo(0.8, 5);
  });

  it("CA-12: un examen corregido a 0 cuenta como 0 (no se confunde con «sin nota»)", async () => {
    const { s, t } = await withSets([test("2026-11-20T10:00:00+00:00", 4, 5), exam("2026-11-25T10:00:00+00:00", 0)]);
    expect((await read(s.id, t.id)).masteryBreakdown.sets).toBeCloseTo(0, 5);
  });

  it("CA-12: las tandas de test y desarrollo siguen igual (4 de 5 = 0,8)", async () => {
    const { s, t } = await withSets([test("2026-11-20T10:00:00+00:00", 4, 5)]);
    expect((await read(s.id, t.id)).masteryBreakdown.sets).toBeCloseTo(0.8, 5);
  });
});
