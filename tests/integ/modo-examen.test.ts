// Modo examen (spec 019): tanda sin solución que corrige Claude con las fotos del usuario.
// crear_practica y ver_practica con modalidad examen (CA-7), terminar un examen (CA-8), guardar_correccion_practica
// (CA-9, CA-10, CA-11), resultados_practica (CA-13), editar_practica (CA-14) y cuentas separadas (CA-16).
// El dominio (CA-12) está en dominio.test.ts, repetir un examen (CA-15) en repetir-tanda.test.ts y el enum (CA-1) en catalogos.test.ts.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { answerPracticeItem, finishPractice } from "@/features/estudios/actions";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { runAsUser } from "@/lib/supabase/owner";
import { withPg } from "../support/db";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("examen-a"), createTestUser("examen-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

type Out = Record<string, unknown>;

function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}
const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);

const tag = () => randomUUID().slice(0, 8);
const FINISHED_AT = "2026-12-01T11:00:00+00:00";
const time = (value: string | null | undefined) => new Date(value as string).getTime();

/** Asignatura, tema y tipo propios con nombres únicos. */
async function newType(user: TestUser, fields: Record<string, unknown> = {}) {
  const id = tag();
  const { data: subject, error: e1 } = await user.db.from("subjects").insert({ name: `Asignatura ${id}` }).select("id").single();
  if (e1) throw e1;
  const { data: topic, error: e2 } = await user.db.from("topics").insert({ subject_id: subject.id, title: `Tema ${id}` }).select("id").single();
  if (e2) throw e2;
  const { data: type, error: e3 } = await user.db.from("exercise_types").insert({ topic_id: topic.id, name: `Tipo ${id}`, ...fields }).select("id").single();
  if (e3) throw e3;
  return type.id as string;
}

type SeedExamItem = { q: string; hint?: string | null; solution?: string; feedback?: string | null };

/** Un examen tal como lo dejaría la app: sin opciones ni respuestas; terminado si lleva `finished_at`. */
async function seedExam(
  user: TestUser,
  typeId: string,
  opts: {
    title?: string | null;
    items?: SeedExamItem[];
    mode?: "examen" | "test" | "desarrollo";
    finished_at?: string | null;
    score?: number | null;
    feedback?: string | null;
    corrected_at?: string | null;
    created_at?: string;
  } = {},
) {
  const items = opts.items ?? [{ q: "Ejercicio 1" }, { q: "Ejercicio 2" }, { q: "Ejercicio 3" }];
  const mode = opts.mode ?? "examen";
  const { data: set, error } = await user.db
    .from("practice_sets")
    .insert({
      exercise_type_id: typeId,
      mode,
      title: opts.title === undefined ? `Examen ${tag()}` : opts.title,
      finished_at: opts.finished_at ?? null,
      total: opts.finished_at ? items.length : null,
      score: opts.score ?? null,
      feedback: opts.feedback ?? null,
      corrected_at: opts.corrected_at ?? (opts.score != null ? FINISHED_AT : null),
      ...(opts.created_at && { created_at: opts.created_at }),
    })
    .select("id, title")
    .single();
  if (error) throw error;
  const { data: rows, error: itemsError } = await user.db
    .from("practice_items")
    .insert(
      items.map((item, position) => ({
        set_id: set.id,
        position,
        question: item.q,
        hint: item.hint ?? null,
        solution: item.solution ?? `Criterios de ${item.q}`,
        feedback: item.feedback ?? null,
        ...(mode === "test" ? { options: ["a", "b"], correct_option: 0 } : {}),
      })),
    )
    .select("id, position");
  if (itemsError) throw itemsError;
  const ids = (rows ?? []).sort((x, y) => x.position - y.position).map((r) => r.id as string);
  return { id: set.id as string, title: set.title as string, items: ids };
}

const snapshot = async (user: TestUser, setId: string) => {
  const { data: set } = await user.db.from("practice_sets").select("*").eq("id", setId).single();
  const { data: items } = await user.db.from("practice_items").select("*").eq("set_id", setId).order("position");
  return { set, items };
};
const typeStatus = async (user: TestUser, typeId: string) => (await user.db.from("exercise_types").select("status").eq("id", typeId).single()).data!.status as string;
const noticeCount = async (user: TestUser) => (await user.db.from("notifications").select("id", { count: "exact", head: true })).count;
const notices = async (user: TestUser, title: string) =>
  ((await user.db.from("notifications").select("kind, title, body, url").eq("title", title)).data ?? []) as Array<Record<string, string>>;
const noticesAt = async (user: TestUser, url: string) =>
  ((await user.db.from("notifications").select("kind, title, body, url").eq("url", url)).data ?? []) as Array<Record<string, string>>;
const sets = (out: Out) => out.tandas as Array<Record<string, unknown>>;

const CRITERIA = "Criterios: 2 puntos por ordenar las aristas, 3 por el árbol. Solución: A-B, B-C.";

// ─── BD: columnas nuevas (spec §6) ─────────────────────────────────

describe("BD: columnas nuevas de un examen (spec §6)", () => {
  it("las columnas existen con su tipo y las filas de antes se siguen leyendo (null)", async () => {
    const columns = await withPg(async (c) => {
      const { rows } = await c.query<{ table_name: string; column_name: string; data_type: string }>(
        `select table_name, column_name, data_type from information_schema.columns
          where table_schema = 'public' and table_name in ('practice_sets', 'practice_items')
            and column_name in ('score', 'feedback', 'corrected_at')`,
      );
      return rows.map((r) => `${r.table_name}.${r.column_name}:${r.data_type}`).sort();
    });
    expect(columns).toEqual(["practice_items.feedback:text", "practice_sets.corrected_at:timestamp with time zone", "practice_sets.feedback:text", "practice_sets.score:numeric"]);

    const typeId = await newType(a);
    const old = await seedExam(a, typeId, { mode: "test", items: [{ q: "Antigua" }] });
    const { set, items } = await snapshot(a, old.id);
    expect(set).toMatchObject({ score: null, feedback: null, corrected_at: null });
    expect(items![0]).toMatchObject({ feedback: null });
  });

  it("score va de 0 a 10; feedback de la tanda, hasta 4 000 letras; feedback de un ejercicio, hasta 1 500", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    const setUpdate = (fields: Record<string, unknown>) => a.db.from("practice_sets").update(fields).eq("id", exam.id);
    const itemUpdate = (fields: Record<string, unknown>) => a.db.from("practice_items").update(fields).eq("id", exam.items[0]);

    expect((await setUpdate({ score: 10.1 })).error).toMatchObject({ code: "23514" });
    expect((await setUpdate({ score: -0.1 })).error).toMatchObject({ code: "23514" });
    expect((await setUpdate({ feedback: "a".repeat(4001) })).error).toMatchObject({ code: "23514" });
    expect((await itemUpdate({ feedback: "a".repeat(1501) })).error).toMatchObject({ code: "23514" });
    expect((await setUpdate({ score: 0 })).error).toBeNull();
    expect((await setUpdate({ score: 10, feedback: "a".repeat(4000) })).error).toBeNull();
    expect((await itemUpdate({ feedback: "a".repeat(1500) })).error).toBeNull();
  });
});

// ─── CA-7: crear y ver un examen ───────────────────────────────────

describe("crear_practica y ver_practica con modalidad examen (CA-7)", () => {
  const exam = (titulo: string, extra: Record<string, unknown> = {}) => ({
    modalidad: "examen",
    titulo,
    ejercicios: [
      { enunciado: "Calcula el árbol de recubrimiento mínimo del grafo $G$.", pista: "Ordena las aristas por peso.", solucion: CRITERIA },
      { enunciado: "Demuestra que Kruskal es correcto.", solucion: "Criterios: 3 puntos por la propiedad de corte." },
    ],
    ...extra,
  });

  it("CA-7: crea la tanda de examen con sus ejercicios, sin opciones, y avisa al móvil con enlace a ella", async () => {
    const typeId = await newType(a);
    const titulo = `Examen de Kruskal ${tag()}`;
    const result = await call(a, "crear_practica", { exercise_type_id: typeId, ...exam(titulo) });
    expect(result.error).toBeUndefined();
    expect(typeof result.id).toBe("string");

    const { set, items } = await snapshot(a, result.id as string);
    expect(set).toMatchObject({ exercise_type_id: typeId, mode: "examen", title: titulo, finished_at: null, correct: null, total: null, score: null, feedback: null, corrected_at: null });
    expect(items!.map((i) => i.position)).toEqual([0, 1]);
    expect(items!.map((i) => i.question)).toEqual(["Calcula el árbol de recubrimiento mínimo del grafo $G$.", "Demuestra que Kruskal es correcto."]);
    expect(items!.map((i) => i.hint)).toEqual(["Ordena las aristas por peso.", null]);
    expect(items!.map((i) => i.solution)).toEqual([CRITERIA, "Criterios: 3 puntos por la propiedad de corte."]);
    for (const item of items!) expect(item).toMatchObject({ options: null, correct_option: null, answer: null, chosen_option: null, correct: null, answered_at: null, feedback: null });

    const sent = await noticesAt(a, `/estudios/practica/${result.id}`);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "claude" });
    expect(sent[0].title).toMatch(/^Nuevo examen/);
    expect(sent[0].title).toContain(titulo);
  });

  it("CA-7: ver_practica devuelve modalidad examen, enunciados, pistas y criterios (solucion), sin opciones ni aciertos", async () => {
    const typeId = await newType(a);
    const titulo = `Examen para ver ${tag()}`;
    const created = await call(a, "crear_practica", { exercise_type_id: typeId, ...exam(titulo) });

    const result = await call(a, "ver_practica", { practice_set_id: created.id as string });
    expect(result).toMatchObject({ id: created.id, titulo, modalidad: "examen", terminada: false, total: 2 });
    expect(result).not.toHaveProperty("aciertos");
    const list = result.ejercicios as Array<Record<string, unknown>>;
    expect(list.map((e) => e.enunciado)).toEqual(["Calcula el árbol de recubrimiento mínimo del grafo $G$.", "Demuestra que Kruskal es correcto."]);
    expect(list[0]).toMatchObject({ pista: "Ordena las aristas por peso.", solucion: CRITERIA });
    expect(list[1]).toMatchObject({ solucion: "Criterios: 3 puntos por la propiedad de corte." });
    for (const item of list) {
      expect(typeof item.id).toBe("string");
      expect(item).not.toHaveProperty("opciones");
      expect(item).not.toHaveProperty("marcada");
    }
    // Aún sin corregir.
    expect(result.nota ?? null).toBeNull();
    expect(result.corregida).toBe(false);
  });

  it("CA-7: con opciones en un ejercicio no guarda nada ni avisa", async () => {
    const typeId = await newType(a);
    const count = await noticeCount(a);
    const result = await call(a, "crear_practica", {
      exercise_type_id: typeId,
      ...exam(`Con opciones ${tag()}`, { ejercicios: [{ enunciado: "Uno", opciones: ["a", "b"], correcta: 0, solucion: "Criterios" }] }),
    });
    expect(result).toMatchObject({ error: expect.stringMatching(/^El ejercicio 1 /) });
    expect((await a.db.from("practice_sets").select("id").eq("exercise_type_id", typeId)).data).toEqual([]);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-7: con un resultado (respuesta modelo) en un ejercicio tampoco guarda nada", async () => {
    const typeId = await newType(a);
    const result = await call(a, "crear_practica", {
      exercise_type_id: typeId,
      ...exam(`Con resultado ${tag()}`, { ejercicios: [{ enunciado: "Uno", resultado: "42", solucion: "Criterios" }] }),
    });
    expect(result).toMatchObject({ error: expect.stringMatching(/^El ejercicio 1 /) });
    expect((await a.db.from("practice_sets").select("id").eq("exercise_type_id", typeId)).data).toEqual([]);
  });

  it("CA-7: sin solucion (criterios) o sin título, no guarda nada ni avisa", async () => {
    const typeId = await newType(a);
    const count = await noticeCount(a);
    await expect(call(a, "crear_practica", { exercise_type_id: typeId, ...exam(`Sin criterios ${tag()}`, { ejercicios: [{ enunciado: "Uno" }] }) })).rejects.toThrow();
    await expect(call(a, "crear_practica", { exercise_type_id: typeId, modalidad: "examen", ejercicios: [{ enunciado: "Uno", solucion: "Criterios" }] })).rejects.toThrow();
    await expect(call(a, "crear_practica", { exercise_type_id: typeId, ...exam("   ") })).rejects.toThrow();
    expect((await a.db.from("practice_sets").select("id").eq("exercise_type_id", typeId)).data).toEqual([]);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-7: las demás modalidades no cambian (un test sigue pidiendo opciones y guardando la correcta)", async () => {
    const typeId = await newType(a);
    const created = await call(a, "crear_practica", {
      exercise_type_id: typeId,
      modalidad: "test",
      titulo: `Test de siempre ${tag()}`,
      ejercicios: [{ enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, solucion: "4" }],
    });
    const { items } = await snapshot(a, created.id as string);
    expect(items![0]).toMatchObject({ options: ["3", "4"], correct_option: 1 });
    const seen = await call(a, "ver_practica", { practice_set_id: created.id as string });
    expect(seen).toMatchObject({ modalidad: "test", aciertos: 0, total: 1 });
    expect(seen).not.toHaveProperty("corregida");
  });
});

// ─── CA-8: terminar un examen ──────────────────────────────────────

describe("terminar un examen (CA-8)", () => {
  it("CA-8: finishPractice pone finished_at, total = nº de ejercicios y correct = null, y no cambia el estado del tipo", async () => {
    // «dominado» a propósito: con la lógica de las otras modalidades (0 aciertos) bajaría a «practicando».
    const typeId = await newType(a, { status: "dominado" });
    const exam = await seedExam(a, typeId);

    expect(await as(a, () => finishPractice(exam.id))).toBeUndefined();

    const { set, items } = await snapshot(a, exam.id);
    expect(set!.finished_at).not.toBeNull();
    expect(set).toMatchObject({ total: 3, correct: null, score: null, feedback: null, corrected_at: null });
    expect(items!.every((i) => i.correct === null && i.chosen_option === null)).toBe(true);
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-8: terminar un examen en un tipo «practicando» o «pendiente» tampoco lo cambia", async () => {
    for (const status of ["practicando", "pendiente"]) {
      const typeId = await newType(a, { status });
      const exam = await seedExam(a, typeId);
      await as(a, () => finishPractice(exam.id));
      expect(await typeStatus(a, typeId), status).toBe(status);
    }
  });

  it("CA-8: answerPracticeItem rechaza un ejercicio de examen y no guarda la respuesta", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId);

    const result = await as(a, () => answerPracticeItem(exam.items[0], null, true));
    expect(result).toMatchObject({ error: expect.any(String) });

    const { items } = await snapshot(a, exam.id);
    expect(items![0]).toMatchObject({ chosen_option: null, correct: null, answered_at: null });
  });

  it("CA-8: en test sigue contando aciertos y fijando el estado del tipo", async () => {
    const typeId = await newType(a, { status: "practicando" });
    const test = await seedExam(a, typeId, { mode: "test", items: [{ q: "P1" }, { q: "P2" }] });
    for (const id of test.items) expect(await as(a, () => answerPracticeItem(id, 0, true))).toBeUndefined();
    expect(await as(a, () => finishPractice(test.id))).toBeUndefined();
    expect((await snapshot(a, test.id)).set).toMatchObject({ correct: 2, total: 2 });
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });
});

// ─── CA-9: guardar la corrección ───────────────────────────────────

describe("guardar_correccion_practica (CA-9)", () => {
  it("CA-9: guarda nota, comentario y comentarios por ejercicio, y avisa; la segunda corrección sustituye a la primera", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    const [e0, e1, e2] = exam.items;

    const first = await call(a, "guardar_correccion_practica", {
      practice_set_id: exam.id,
      nota: 7.5,
      comentario: "Buen planteamiento, pero falta justificar el último paso.",
      ejercicios: [
        { id: e0, comentario: "Bien: ordenas las aristas y eliges las correctas." },
        { id: e1, comentario: "Te falta la justificación del corte." },
      ],
    });
    expect(first.error).toBeUndefined();
    let state = await snapshot(a, exam.id);
    expect(Number(state.set!.score)).toBe(7.5);
    expect(state.set).toMatchObject({ feedback: "Buen planteamiento, pero falta justificar el último paso." });
    expect(state.set!.corrected_at).not.toBeNull();
    expect(state.items!.map((i) => i.feedback ?? null)).toEqual(["Bien: ordenas las aristas y eliges las correctas.", "Te falta la justificación del corte.", null]);
    // La tanda sigue terminada y los ejercicios sin responder: la corrección no toca las respuestas.
    expect(state.set!.finished_at).not.toBeNull();
    expect(state.items!.every((i) => i.correct === null && i.chosen_option === null)).toBe(true);

    const firstAt = state.set!.corrected_at as string;
    const notice1 = await notices(a, `Corrección de «${exam.title}»: 7,5/10`);
    expect(notice1).toHaveLength(1);
    expect(notice1[0]).toMatchObject({ kind: "claude", title: `Corrección de «${exam.title}»: 7,5/10`, url: `/estudios/practica/${exam.id}` });

    // Una corrección nueva sustituye a la anterior: los comentarios por ejercicio que no cita se vacían.
    const second = await call(a, "guardar_correccion_practica", {
      practice_set_id: exam.id,
      nota: 8.3,
      comentario: "Mucho mejor tras revisar.",
      ejercicios: [{ id: e2, comentario: "El único que queda por pulir." }],
    });
    expect(second.error).toBeUndefined();
    state = await snapshot(a, exam.id);
    expect(Number(state.set!.score)).toBe(8.3);
    expect(state.set).toMatchObject({ feedback: "Mucho mejor tras revisar." });
    expect(state.items!.map((i) => i.feedback || null)).toEqual([null, null, "El único que queda por pulir."]);
    expect(time(state.set!.corrected_at as string)).toBeGreaterThanOrEqual(time(firstAt));
    expect(await notices(a, `Corrección de «${exam.title}»: 8,3/10`)).toHaveLength(1);
  });

  it("CA-9: sin comentarios por ejercicio guarda solo la nota y el comentario general", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    expect((await call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 10, comentario: "Perfecto." })).error).toBeUndefined();
    const { set, items } = await snapshot(a, exam.id);
    expect(Number(set!.score)).toBe(10);
    expect(set).toMatchObject({ feedback: "Perfecto." });
    expect(items!.every((i) => !i.feedback)).toBe(true);
  });

  it("CA-9: una nota con más de un decimal se redondea a 1 decimal", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    await call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 6.46, comentario: "Justo." });
    expect(Number((await snapshot(a, exam.id)).set!.score)).toBe(6.5);
  });

  it("CA-9: la tanda de otro usuario da «Tanda no encontrada» y no cambia nada ni avisa", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT, items: [{ q: "P1", feedback: "Comentario previo" }] });
    const before = await snapshot(a, exam.id);
    const counts = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(
      await call(b, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 9, comentario: "Robada", ejercicios: [{ id: exam.items[0], comentario: "Mío" }] }),
    ).toEqual({ error: "Tanda no encontrada" });
    expect(await call(b, "guardar_correccion_practica", { practice_set_id: randomUUID(), nota: 9, comentario: "Nada" })).toEqual({ error: "Tanda no encontrada" });

    expect(await snapshot(a, exam.id)).toEqual(before);
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(counts);
  });
});

// ─── CA-10: lo que no se guarda ────────────────────────────────────

describe("guardar_correccion_practica: validación antes de guardar (CA-10)", () => {
  const notSaved = async (user: TestUser, setId: string, before: Awaited<ReturnType<typeof snapshot>>, count: number | null) => {
    expect(await snapshot(user, setId)).toEqual(before);
    expect(await noticeCount(user)).toBe(count);
  };

  it("CA-10: un examen sin terminar da error y no guarda nada", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId);
    const before = await snapshot(a, exam.id);
    const count = await noticeCount(a);
    const result = await call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 7, comentario: "Aún no", ejercicios: [{ id: exam.items[0], comentario: "x" }] });
    expect(result).toMatchObject({ error: expect.any(String) });
    expect(result.error).not.toBe("Tanda no encontrada");
    await notSaved(a, exam.id, before, count);
  });

  it("CA-10: una tanda de test (terminada) da error y no guarda nada", async () => {
    const typeId = await newType(a);
    const test = await seedExam(a, typeId, { mode: "test", finished_at: FINISHED_AT });
    const before = await snapshot(a, test.id);
    const count = await noticeCount(a);
    const result = await call(a, "guardar_correccion_practica", { practice_set_id: test.id, nota: 7, comentario: "No es un examen" });
    expect(result).toMatchObject({ error: expect.any(String) });
    expect(result.error).not.toBe("Tanda no encontrada");
    await notSaved(a, test.id, before, count);
  });

  it("CA-10: una id de ejercicio de otra tanda (de A o de B) da error y no guarda ni la nota ni los comentarios", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    const other = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    const ofB = await seedExam(b, await newType(b), { finished_at: FINISHED_AT });
    const otherBefore = await snapshot(a, other.id);
    const before = await snapshot(a, exam.id);
    const count = await noticeCount(a);

    for (const foreign of [other.items[0], ofB.items[0], randomUUID()]) {
      const result = await call(a, "guardar_correccion_practica", {
        practice_set_id: exam.id,
        nota: 9,
        comentario: "No debe guardarse",
        ejercicios: [{ id: exam.items[0], comentario: "Este sí es de la tanda" }, { id: foreign, comentario: "Este no" }],
      });
      expect(result, foreign).toMatchObject({ error: expect.any(String) });
    }
    await notSaved(a, exam.id, before, count);
    expect(await snapshot(a, other.id)).toEqual(otherBefore);
  });

  it("CA-10: una nota fuera de 0–10 no llega a guardarse", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    const before = await snapshot(a, exam.id);
    const count = await noticeCount(a);
    for (const nota of [11, -1, 10.1]) {
      await expect(call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota, comentario: "Fuera de rango" }), String(nota)).rejects.toThrow();
    }
    await notSaved(a, exam.id, before, count);
  });

  it("CA-10: una corrección ya guardada no cambia si la siguiente falla", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    await call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 6, comentario: "Primera", ejercicios: [{ id: exam.items[0], comentario: "Uno" }] });
    const before = await snapshot(a, exam.id);
    const count = await noticeCount(a);
    const result = await call(a, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 9, comentario: "Segunda", ejercicios: [{ id: randomUUID(), comentario: "Ajeno" }] });
    expect(result).toMatchObject({ error: expect.any(String) });
    await notSaved(a, exam.id, before, count);
  });
});

// ─── CA-11: estado del tipo ────────────────────────────────────────

describe("guardar_correccion_practica: estado del tipo (CA-11)", () => {
  const grade = (setId: string, nota: number) => call(a, "guardar_correccion_practica", { practice_set_id: setId, nota, comentario: `Nota ${nota}` });

  /** Un tipo con un examen antiguo ya corregido (5) y otro más reciente sin corregir. */
  async function twoExams(status = "practicando") {
    const typeId = await newType(a, { status });
    const older = await seedExam(a, typeId, { finished_at: "2026-11-20T10:00:00+00:00", score: 5, feedback: "Antiguo", created_at: "2026-11-20T09:00:00+00:00" });
    const newer = await seedExam(a, typeId, { finished_at: "2026-11-25T10:00:00+00:00", created_at: "2026-11-25T09:00:00+00:00" });
    return { typeId, older, newer };
  }

  it("CA-11: corregir con 8,5 la última tanda terminada deja el tipo «dominado»", async () => {
    const { typeId, newer } = await twoExams();
    expect((await grade(newer.id, 8.5)).error).toBeUndefined();
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-11: corregirla después con 6 baja el tipo a «practicando»", async () => {
    const { typeId, newer } = await twoExams();
    await grade(newer.id, 8.5);
    expect(await typeStatus(a, typeId)).toBe("dominado");
    expect((await grade(newer.id, 6)).error).toBeUndefined();
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });

  it("CA-11: el listón es 8: con 8 se domina y con 7,9 no", async () => {
    const { typeId, newer } = await twoExams();
    await grade(newer.id, 7.9);
    expect(await typeStatus(a, typeId)).toBe("practicando");
    await grade(newer.id, 8);
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-11: corregir una tanda que no es la última terminada no cambia el estado del tipo", async () => {
    const dominated = await twoExams("dominado");
    expect((await grade(dominated.older.id, 6)).error).toBeUndefined();
    expect(await typeStatus(a, dominated.typeId)).toBe("dominado");

    const practising = await twoExams("practicando");
    expect((await grade(practising.older.id, 9.5)).error).toBeUndefined();
    expect(await typeStatus(a, practising.typeId)).toBe("practicando");
    // La nota del antiguo sí se guarda.
    expect(Number((await snapshot(a, practising.older.id)).set!.score)).toBe(9.5);
  });

  it("CA-11: si una tanda de test terminó después, el examen corregido no es la última y el tipo no cambia", async () => {
    const typeId = await newType(a, { status: "practicando" });
    const exam = await seedExam(a, typeId, { finished_at: "2026-11-20T10:00:00+00:00" });
    await seedExam(a, typeId, { mode: "test", finished_at: "2026-11-25T10:00:00+00:00", items: [{ q: "P1" }] });
    await grade(exam.id, 9);
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });

  it("CA-11: un examen solo (la única tanda terminada) corregido con 9 domina el tipo", async () => {
    const typeId = await newType(a, { status: "pendiente" });
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT });
    await grade(exam.id, 9);
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-11: una corrección que falla no toca el estado del tipo", async () => {
    const typeId = await newType(a, { status: "practicando" });
    const exam = await seedExam(a, typeId);
    const result = await grade(exam.id, 9);
    expect(result).toMatchObject({ error: expect.any(String) });
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });
});

// ─── CA-13: resultados_practica ────────────────────────────────────

describe("resultados_practica con exámenes (CA-13)", () => {
  it("CA-13: el examen sin corregir sale con corregida: false y sin nota; el corregido, con nota, comentario y el de cada ejercicio", async () => {
    const typeId = await newType(a);
    const pending = await seedExam(a, typeId, { title: "Pendiente de corregir", finished_at: "2026-12-01T10:00:00+00:00", created_at: "2026-12-01T09:00:00+00:00" });
    const graded = await seedExam(a, typeId, {
      title: "Ya corregido",
      finished_at: "2026-12-02T10:00:00+00:00",
      created_at: "2026-12-02T09:00:00+00:00",
      score: 7.5,
      feedback: "Buen examen, flojo en demostraciones.",
      items: [{ q: "Uno", feedback: "Comentario del uno" }, { q: "Dos", feedback: "Comentario del dos" }],
    });

    const result = await call(a, "resultados_practica", { exercise_type_id: typeId });
    const byId = new Map(sets(result).map((s) => [s.id as string, s]));

    const p = byId.get(pending.id)!;
    expect(p).toMatchObject({ titulo: "Pendiente de corregir", modalidad: "examen", terminada: true, corregida: false });
    expect(p.nota ?? null).toBeNull();
    expect(p).not.toHaveProperty("aciertos");

    const g = byId.get(graded.id)!;
    expect(g).toMatchObject({ titulo: "Ya corregido", modalidad: "examen", terminada: true, corregida: true, nota: 7.5, comentario: "Buen examen, flojo en demostraciones." });
    expect(g).not.toHaveProperty("aciertos");
    // El comentario de cada ejercicio viaja con la tanda.
    expect(JSON.stringify(g)).toContain("Comentario del uno");
    expect(JSON.stringify(g)).toContain("Comentario del dos");
  });

  it("CA-13: una tanda de test del mismo tipo conserva sus aciertos y no lleva nota", async () => {
    const typeId = await newType(a);
    const test = await seedExam(a, typeId, { mode: "test", finished_at: FINISHED_AT, items: [{ q: "P1" }] });
    await seedExam(a, typeId, { finished_at: FINISHED_AT, score: 6 });
    const result = await call(a, "resultados_practica", { exercise_type_id: typeId });
    const entry = sets(result).find((s) => s.id === test.id)!;
    expect(entry).toMatchObject({ modalidad: "test", terminada: true, aciertos: 0, total: 1 });
    expect(entry).not.toHaveProperty("nota");
  });

  it("CA-13: ver_practica de un examen corregido devuelve nota, corregida, comentario y el comentario de cada ejercicio, junto a los criterios", async () => {
    const typeId = await newType(a);
    const graded = await seedExam(a, typeId, {
      title: "Corregido para ver",
      finished_at: FINISHED_AT,
      score: 9,
      feedback: "Muy bien.",
      items: [{ q: "Uno", solution: "Criterios uno", feedback: "Comentario del uno" }, { q: "Dos", solution: "Criterios dos" }],
    });
    const result = await call(a, "ver_practica", { practice_set_id: graded.id });
    expect(result).toMatchObject({ modalidad: "examen", terminada: true, corregida: true, nota: 9, comentario: "Muy bien." });
    expect(result).not.toHaveProperty("aciertos");
    const list = result.ejercicios as Array<Record<string, unknown>>;
    expect(list[0]).toMatchObject({ enunciado: "Uno", solucion: "Criterios uno", comentario: "Comentario del uno" });
    expect(list[1]).toMatchObject({ enunciado: "Dos", solucion: "Criterios dos" });
    expect(list[1].comentario ?? null).toBeNull();
  });
});

// ─── CA-14: editar un examen ───────────────────────────────────────

describe("editar_practica con un examen (CA-14)", () => {
  it("CA-14: un examen sin corregir se edita sin reabrirse: conserva finished_at y cambia el enunciado y los criterios", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT, items: [{ q: "Enunciado 1", solution: "Criterios 1" }, { q: "Enunciado 2", solution: "Criterios 2" }] });

    const result = await call(a, "editar_practica", {
      practice_set_id: exam.id,
      ejercicios: [
        { id: exam.items[0], enunciado: "Enunciado 1 corregido", pista: "Una pista nueva", solucion: "Criterios 1 nuevos" },
        { id: exam.items[1], enunciado: "Enunciado 2", solucion: "Criterios 2" },
        { enunciado: "Un tercero", solucion: "Criterios 3" },
      ],
    });
    expect(result.error).toBeUndefined();
    expect(result.reabierta).not.toBe(true);

    const { set, items } = await snapshot(a, exam.id);
    expect(time(set!.finished_at as string)).toBe(time(FINISHED_AT));
    expect(items!.map((i) => i.question)).toEqual(["Enunciado 1 corregido", "Enunciado 2", "Un tercero"]);
    expect(items![0]).toMatchObject({ hint: "Una pista nueva", solution: "Criterios 1 nuevos", options: null, correct_option: null });
    expect(items!.slice(0, 2).map((i) => i.id)).toEqual(exam.items);
    expect(set!.mode).toBe("examen");
  });

  it("CA-14: un examen sin terminar también se edita", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { items: [{ q: "Enunciado 1" }] });
    const result = await call(a, "editar_practica", { practice_set_id: exam.id, ejercicios: [{ id: exam.items[0], enunciado: "Otro enunciado", solucion: "Criterios" }] });
    expect(result.error).toBeUndefined();
    const { set, items } = await snapshot(a, exam.id);
    expect(set!.finished_at).toBeNull();
    expect(items![0]).toMatchObject({ question: "Otro enunciado" });
  });

  it("CA-14: un examen corregido da «La tanda ya está corregida: crea otra» y no cambia nada", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT, score: 7.5, feedback: "Comentario", items: [{ q: "Enunciado 1", feedback: "Del uno" }] });
    const before = await snapshot(a, exam.id);
    const count = await noticeCount(a);

    const result = await call(a, "editar_practica", { practice_set_id: exam.id, ejercicios: [{ id: exam.items[0], enunciado: "Lo cambio", solucion: "Criterios" }] });
    expect(result).toEqual({ error: "La tanda ya está corregida: crea otra" });

    expect(await snapshot(a, exam.id)).toEqual(before);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-14: en un examen, un ejercicio con opciones da error y no cambia nada", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT, items: [{ q: "Enunciado 1" }] });
    const before = await snapshot(a, exam.id);
    const result = await call(a, "editar_practica", {
      practice_set_id: exam.id,
      ejercicios: [{ id: exam.items[0], enunciado: "Enunciado 1", opciones: ["a", "b"], correcta: 0, solucion: "Criterios" }],
    });
    expect(result).toMatchObject({ error: expect.stringMatching(/^El ejercicio 1 /) });
    expect(await snapshot(a, exam.id)).toEqual(before);
  });
});

// ─── CA-16: cuentas separadas ──────────────────────────────────────

describe("cuentas separadas: el examen y su nota son del usuario (CA-16)", () => {
  it("CA-16: por SQL, B no ve ni cambia la nota, el comentario ni los criterios de A", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, {
      finished_at: FINISHED_AT,
      score: 8,
      feedback: "Comentario de A",
      items: [{ q: "Privado", solution: "Criterios privados de A", feedback: "Comentario del ejercicio de A" }],
    });
    const before = await snapshot(a, exam.id);

    const read = await b.db.from("practice_sets").select("score, feedback, corrected_at").eq("id", exam.id);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);
    const readItems = await b.db.from("practice_items").select("solution, feedback").eq("set_id", exam.id);
    expect(readItems.error).toBeNull();
    expect(readItems.data).toEqual([]);

    const updateSet = await b.db.from("practice_sets").update({ score: 0, feedback: "De B" }).eq("id", exam.id).select("id");
    expect(updateSet.error).toBeNull();
    expect(updateSet.data).toEqual([]);
    const updateItem = await b.db.from("practice_items").update({ feedback: "De B", solution: "De B" }).eq("id", exam.items[0]).select("id");
    expect(updateItem.error).toBeNull();
    expect(updateItem.data).toEqual([]);

    expect(await snapshot(a, exam.id)).toEqual(before);
  });

  it("CA-16: por MCP, B no puede ver, corregir ni editar el examen de A, ni leer sus resultados", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId, { finished_at: FINISHED_AT, score: 8, feedback: "Comentario de A", items: [{ q: "Privado", solution: "Criterios privados de A" }] });
    const before = await snapshot(a, exam.id);
    const counts = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(await call(b, "ver_practica", { practice_set_id: exam.id })).toEqual({ error: "Tanda no encontrada" });
    expect(await call(b, "guardar_correccion_practica", { practice_set_id: exam.id, nota: 1, comentario: "De B" })).toEqual({ error: "Tanda no encontrada" });
    expect(await call(b, "editar_practica", { practice_set_id: exam.id, titulo: "De B" })).toEqual({ error: "Tanda no encontrada" });
    const results = await call(b, "resultados_practica", { exercise_type_id: typeId });
    expect(results).toEqual({ error: "Tipo de ejercicio no encontrado" });
    expect(JSON.stringify(results)).not.toContain("Criterios privados de A");

    expect(await snapshot(a, exam.id)).toEqual(before);
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(counts);
  });

  it("CA-16: B no puede terminar el examen de A", async () => {
    const typeId = await newType(a);
    const exam = await seedExam(a, typeId);
    const before = await snapshot(a, exam.id);

    const finish = await as(b, () => finishPractice(exam.id));
    expect(finish).toMatchObject({ error: expect.any(String) });
    expect(await snapshot(a, exam.id)).toEqual(before);
  });
});
