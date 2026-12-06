// Método de la profesora, títulos de tandas y tandas editables por Claude (spec 012):
// guardar_guia con metodo y fuente, crear_practica con titulo, ver_practica, editar_practica,
// avisos, columnas nuevas y cuentas separadas.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPracticeView } from "@/features/estudios/queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("practica-a"), createTestUser("practica-b")]);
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

const GUIDE_SOURCE_REQUIRED = "Indica la fuente: el archivo y la página donde la profesora explica el método";
const GUIDE_SAVED = "Guía guardada y avisado al móvil.";
const ANSWERED_AT = "2026-12-01T10:00:00+00:00";
const tag = () => randomUUID().slice(0, 8);

/** Asignatura, tema y tipo propios con nombres únicos (los avisos y las lecturas se buscan por ellos). */
async function newType(user: TestUser, fields: Record<string, unknown> = {}) {
  const id = tag();
  const names = { subject: `Asignatura ${id}`, topic: `Tema ${id}`, type: `Tipo ${id}` };
  const { data: subject, error: e1 } = await user.db.from("subjects").insert({ name: names.subject }).select("id").single();
  if (e1) throw e1;
  const { data: topic, error: e2 } = await user.db.from("topics").insert({ subject_id: subject.id, title: names.topic }).select("id").single();
  if (e2) throw e2;
  const { data: type, error: e3 } = await user.db
    .from("exercise_types")
    .insert({ topic_id: topic.id, name: names.type, ...fields })
    .select("id")
    .single();
  if (e3) throw e3;
  return { subjectId: subject.id as string, topicId: topic.id as string, typeId: type.id as string, names };
}

type SeedItem = {
  q: string;
  options?: string[] | null;
  correct_option?: number | null;
  chosen?: number | null;
  correct?: boolean | null;
  answer?: string | null;
};

/** Una tanda con sus ejercicios, tal como los dejaría la app (los respondidos llevan `answered_at`). */
async function seedSet(
  user: TestUser,
  typeId: string,
  opts: { mode?: "test" | "desarrollo"; title?: string | null; items: SeedItem[]; finished_at?: string | null; correct?: number | null; total?: number | null; created_at?: string },
) {
  const { data: set, error } = await user.db
    .from("practice_sets")
    .insert({
      exercise_type_id: typeId,
      mode: opts.mode ?? "test",
      title: opts.title ?? null,
      finished_at: opts.finished_at ?? null,
      correct: opts.correct ?? null,
      total: opts.total ?? null,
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
        correct_option: item.correct_option === undefined ? 0 : item.correct_option,
        answer: item.answer ?? null,
        solution: "Solución",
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

/** Lo que Claude manda para un ejercicio que se queda igual. */
const keep = (id: string, item: SeedItem, over: Record<string, unknown> = {}) => ({
  id,
  enunciado: item.q,
  opciones: item.options === undefined ? ["a", "b", "c"] : (item.options ?? undefined),
  correcta: item.correct_option === undefined ? 0 : (item.correct_option ?? undefined),
  solucion: "Solución",
  ...over,
});

const snapshot = async (user: TestUser, setId: string) => {
  const { data: set } = await user.db.from("practice_sets").select("id, exercise_type_id, mode, title, finished_at, correct, total").eq("id", setId).single();
  const { data: items } = await user.db.from("practice_items").select("*").eq("set_id", setId).order("position");
  return { set, items };
};
const typeStatus = async (user: TestUser, typeId: string) =>
  (await user.db.from("exercise_types").select("status").eq("id", typeId).single()).data!.status as string;
const readType = async (user: TestUser, typeId: string) =>
  (await user.db.from("exercise_types").select("guide, guide_at, guide_method, guide_source").eq("id", typeId).single()).data;
const notices = async (user: TestUser, title: string) =>
  ((await user.db.from("notifications").select("kind, title, body, url").eq("title", title)).data ?? []) as Array<Record<string, string>>;
const noticeCount = async (user: TestUser) => (await user.db.from("notifications").select("id", { count: "exact", head: true })).count;
const time = (value: string | null | undefined) => new Date(value as string).getTime();

// ─── BD ────────────────────────────────────────────────────────────

describe("BD: columnas nuevas (CA-5, CA-8)", () => {
  it("CA-5: guide_method solo admite «profesora» o «claude» y guide_source hasta 300 letras", async () => {
    const { typeId } = await newType(a);
    const bad = (fields: Record<string, unknown>) => a.db.from("exercise_types").update(fields).eq("id", typeId);
    expect((await bad({ guide_method: "otra" })).error).toMatchObject({ code: "23514" });
    expect((await bad({ guide_source: "a".repeat(301) })).error).toMatchObject({ code: "23514" });
    expect((await bad({ guide_method: "profesora", guide_source: "a".repeat(300) })).error).toBeNull();
    expect((await bad({ guide_method: "claude", guide_source: null })).error).toBeNull();
  });

  it("CA-5: los tipos de antes (sin método ni fuente) se siguen leyendo", async () => {
    const { typeId } = await newType(a);
    expect(await readType(a, typeId)).toEqual({ guide: null, guide_at: null, guide_method: null, guide_source: null });
  });

  it("CA-8: el título de una tanda tiene de 1 a 120 letras y puede faltar (las antiguas)", async () => {
    const { typeId } = await newType(a);
    const insert = (title: string | null) => a.db.from("practice_sets").insert({ exercise_type_id: typeId, mode: "test", title });
    expect((await insert("")).error).toMatchObject({ code: "23514" });
    expect((await insert("a".repeat(121))).error).toMatchObject({ code: "23514" });
    expect((await insert("a".repeat(120))).error).toBeNull();
    expect((await insert(null)).error).toBeNull();
  });
});

// ─── Método de la guía ─────────────────────────────────────────────

describe("método: guardar_guia (CA-4, CA-5, CA-7)", () => {
  it("CA-4: con «profesora» y sin fuente (o con solo espacios) da el error y no guarda ni avisa", async () => {
    const { typeId } = await newType(a, { guide: "Guía vieja", guide_at: ANSWERED_AT, guide_method: "claude", guide_source: "motivo" });
    const before = await readType(a, typeId);
    const count = await noticeCount(a);

    expect(await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Pasos nuevos", metodo: "profesora" })).toEqual({ error: GUIDE_SOURCE_REQUIRED });
    expect(await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Pasos nuevos", metodo: "profesora", fuente: "   " })).toEqual({
      error: GUIDE_SOURCE_REQUIRED,
    });

    expect(await readType(a, typeId)).toEqual(before);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-4: con «claude» guarda sin fuente (fuente a null) y avisa", async () => {
    const { typeId, names } = await newType(a);
    expect(await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Pasos", metodo: "claude" })).toEqual({ mensaje: GUIDE_SAVED });
    expect(await readType(a, typeId)).toMatchObject({ guide: "## Pasos", guide_method: "claude", guide_source: null });
    expect(await notices(a, `Claude te ha explicado «${names.type}»`)).toEqual([
      { kind: "claude", title: `Claude te ha explicado «${names.type}»`, body: "La guía ya está en el tipo de ejercicio.", url: `/estudios/ejercicio/${typeId}` },
    ]);
  });

  it("CA-5: guarda método y fuente, y al guardar otra guía se sustituyen los dos", async () => {
    const { typeId } = await newType(a);
    const source = "Tema 3.pdf, pág. 12";
    expect(await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Primera", metodo: "profesora", fuente: `  ${source}  ` })).toEqual({
      mensaje: GUIDE_SAVED,
    });
    const first = await readType(a, typeId);
    expect(first).toMatchObject({ guide: "## Primera", guide_method: "profesora", guide_source: source });
    expect(first!.guide_at).not.toBeNull();

    await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Segunda", metodo: "claude" });
    const second = await readType(a, typeId);
    expect(second).toMatchObject({ guide: "## Segunda", guide_method: "claude", guide_source: null });
    expect(time(second!.guide_at)).toBeGreaterThanOrEqual(time(first!.guide_at));
  });

  it("CA-5: con «claude» la fuente es opcional y sirve de motivo", async () => {
    const { typeId } = await newType(a);
    await call(a, "guardar_guia", { exercise_type_id: typeId, guia: "## Pasos", metodo: "claude", fuente: "la teoría no explica este tipo" });
    expect(await readType(a, typeId)).toMatchObject({ guide_method: "claude", guide_source: "la teoría no explica este tipo" });
  });

  it("CA-7: resultados_practica devuelve el método y la fuente de la guía, o null si no hay guía", async () => {
    const withGuide = await newType(a);
    await call(a, "guardar_guia", { exercise_type_id: withGuide.typeId, guia: "## Pasos", metodo: "profesora", fuente: "Tema 3.pdf, pág. 12" });
    expect(await call(a, "resultados_practica", { exercise_type_id: withGuide.typeId })).toMatchObject({
      metodo_guia: "profesora",
      fuente_guia: "Tema 3.pdf, pág. 12",
      guia: "## Pasos",
    });

    const without = await newType(a);
    const result = await call(a, "resultados_practica", { exercise_type_id: without.typeId });
    expect(result.metodo_guia).toBeNull();
    expect(result.fuente_guia).toBeNull();
  });

  it("CA-4: B no puede guardar una guía en un tipo de A", async () => {
    const { typeId } = await newType(a);
    const count = await noticeCount(b);
    await call(b, "guardar_guia", { exercise_type_id: typeId, guia: "## De B", metodo: "claude" });
    expect(await readType(a, typeId)).toMatchObject({ guide: null, guide_method: null });
    expect(await noticeCount(b)).toBe(count);
  });
});

// ─── Títulos ───────────────────────────────────────────────────────

describe("títulos: crear_practica (CA-8, CA-9, CA-10)", () => {
  const items = [
    { enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, solucion: "4" },
    { enunciado: "¿3+3?", opciones: ["5", "6"], correcta: 1, solucion: "6" },
  ];

  it("CA-8: guarda el título, recortado, en practice_sets.title", async () => {
    const { typeId } = await newType(a);
    const result = await call(a, "crear_practica", { exercise_type_id: typeId, modalidad: "test", ejercicios: items, titulo: "  Test de Kruskal 1  " });
    expect(typeof result.id).toBe("string");
    const { data } = await a.db.from("practice_sets").select("title, mode").eq("id", result.id as string).single();
    expect(data).toEqual({ title: "Test de Kruskal 1", mode: "test" });
  });

  it("CA-10: avisa con el título de la tanda y enlace a ella", async () => {
    const { typeId } = await newType(a);
    const titulo = `Test de Kruskal ${tag()}`;
    const result = await call(a, "crear_practica", { exercise_type_id: typeId, modalidad: "test", ejercicios: items, titulo });
    expect(await notices(a, `Claude te ha preparado la tanda «${titulo}»`)).toEqual([
      {
        kind: "claude",
        title: `Claude te ha preparado la tanda «${titulo}»`,
        body: "2 ejercicios de test, con pista y solución.",
        url: `/estudios/practica/${result.id}`,
      },
    ]);
  });

  it("CA-10: resultados_practica lleva el id y el título de cada tanda, y «Tanda N» en las antiguas", async () => {
    const { typeId } = await newType(a);
    const old = await seedSet(a, typeId, { items: [{ q: "Antigua" }], created_at: "2026-11-01T10:00:00+00:00" });
    const created = await call(a, "crear_practica", { exercise_type_id: typeId, modalidad: "test", ejercicios: items, titulo: "Test de Kruskal 1" });

    const result = await call(a, "resultados_practica", { exercise_type_id: typeId });
    const sets = result.tandas as Array<{ id: string; titulo: string }>;
    expect(sets.map((s) => s.titulo)).toEqual(["Tanda 1", "Test de Kruskal 1"]);
    expect(sets.map((s) => s.id)).toEqual([old.id, created.id]);
  });

  it("CA-9: una tanda sin título es «Tanda N» según su orden dentro del tipo (la más antigua es la 1)", async () => {
    const { typeId } = await newType(a);
    const sets: Array<{ id: string; items: string[] }> = [];
    for (const day of ["2026-11-01", "2026-11-02", "2026-11-03"]) {
      sets.push(await seedSet(a, typeId, { items: [{ q: "P" }], created_at: `${day}T10:00:00+00:00` }));
    }
    const view = (await runAsUser(a.email, () => getPracticeView(sets[1].id))) as unknown as { number: number };
    expect(view.number).toBe(2);
    const first = (await runAsUser(a.email, () => getPracticeView(sets[0].id))) as unknown as { number: number };
    const last = (await runAsUser(a.email, () => getPracticeView(sets[2].id))) as unknown as { number: number };
    expect([first.number, last.number]).toEqual([1, 3]);
  });
});

// ─── Editar ────────────────────────────────────────────────────────

describe("editar: ver_practica (CA-11)", () => {
  it("CA-11: devuelve la tanda con el id de cada ejercicio y lo que marcó el usuario", async () => {
    const { typeId, names } = await newType(a);
    const items: SeedItem[] = [
      { q: "Bien", options: ["a", "b", "c"], correct_option: 1, chosen: 1, correct: true },
      { q: "Mal", options: ["a", "b", "c"], correct_option: 2, chosen: 0, correct: false },
      { q: "Sin responder", options: ["a", "b"], correct_option: 0 },
    ];
    const set = await seedSet(a, typeId, { title: "Test de ver", items });

    const result = await call(a, "ver_practica", { practice_set_id: set.id });
    expect(result).toMatchObject({
      id: set.id,
      titulo: "Test de ver",
      modalidad: "test",
      tipo: names.type,
      exercise_type_id: typeId,
      tema: names.topic,
      asignatura: names.subject,
      terminada: false,
      aciertos: 1,
      total: 3,
      sin_responder: 1,
    });
    const list = result.ejercicios as Array<Record<string, unknown>>;
    expect(list.map((e) => e.id)).toEqual(set.items);
    expect(list[0]).toMatchObject({ enunciado: "Bien", opciones: ["a", "b", "c"], correcta: 1, marcada: 1, acerto: true, respondido: true, solucion: "Solución", pista: null });
    expect(list[1]).toMatchObject({ enunciado: "Mal", correcta: 2, marcada: 0, acerto: false, respondido: true });
    expect(list[2]).toMatchObject({ enunciado: "Sin responder", opciones: ["a", "b"], correcta: 0, marcada: null, acerto: null, respondido: false });
  });

  it("CA-11: una tanda terminada lo dice; sin título sale «Tanda N»", async () => {
    const { typeId } = await newType(a);
    const set = await seedSet(a, typeId, {
      items: [{ q: "P", correct_option: 0, chosen: 0, correct: true }],
      finished_at: ANSWERED_AT,
      correct: 1,
      total: 1,
    });
    expect(await call(a, "ver_practica", { practice_set_id: set.id })).toMatchObject({ titulo: "Tanda 1", terminada: true, aciertos: 1, total: 1, sin_responder: 0 });
  });

  it("CA-11: en desarrollo enseña el resultado en vez de las opciones", async () => {
    const { typeId } = await newType(a);
    const set = await seedSet(a, typeId, {
      mode: "desarrollo",
      title: "Desarrollo de prueba",
      items: [{ q: "Calcula", options: null, correct_option: null, answer: "42", correct: true }],
    });
    const result = await call(a, "ver_practica", { practice_set_id: set.id });
    const [first] = result.ejercicios as Array<Record<string, unknown>>;
    expect(result.modalidad).toBe("desarrollo");
    expect(first).toMatchObject({ enunciado: "Calcula", resultado: "42", respondido: true, acerto: true });
    expect(first).not.toHaveProperty("opciones");
  });

  it("CA-11: una tanda ajena o que no existe da «Tanda no encontrada»", async () => {
    const { typeId } = await newType(a);
    const set = await seedSet(a, typeId, { title: "Privada", items: [{ q: "P" }] });
    expect(await call(b, "ver_practica", { practice_set_id: set.id })).toEqual({ error: "Tanda no encontrada" });
    expect(await call(a, "ver_practica", { practice_set_id: randomUUID() })).toEqual({ error: "Tanda no encontrada" });
  });
});

describe("editar: editar_practica (CA-12, CA-13)", () => {
  it("CA-12: conserva, recalcula, borra la respuesta, añade y quita según cada ejercicio", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [
      { q: "Q1", correct_option: 0, chosen: 0, correct: true },
      { q: "Q2", correct_option: 0, chosen: 1, correct: false },
      { q: "Q3", correct_option: 1, chosen: 1, correct: true },
      { q: "Q4", correct_option: 2, chosen: 0, correct: false },
    ];
    const set = await seedSet(a, typeId, { title: `Editar ${tag()}`, items });
    const [id1, id2, id3, id4] = set.items;

    const result = await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [
        keep(id1, items[0], { pista: "Pista nueva" }),
        keep(id2, items[1], { correcta: 1 }),
        keep(id3, items[2], { enunciado: "Q3 reescrito" }),
        { enunciado: "Q nuevo", opciones: ["x", "y"], correcta: 1, solucion: "Sol nueva" },
      ],
    });
    expect(result).toMatchObject({ mensaje: "Tanda cambiada y avisado al móvil.", terminada: false, reabierta: false, sin_responder: 2 });

    const { items: rows } = await snapshot(a, set.id);
    expect(rows!.map((r) => r.position)).toEqual([0, 1, 2, 3]);
    expect(rows!.map((r) => r.id).slice(0, 3)).toEqual([id1, id2, id3]);
    expect(rows!.map((r) => r.id)).not.toContain(id4);
    // 1: otra pista, la respuesta se conserva tal cual.
    expect(rows![0]).toMatchObject({ question: "Q1", hint: "Pista nueva", chosen_option: 0, correct: true });
    expect(time(rows![0].answered_at)).toBe(time(ANSWERED_AT));
    // 2: solo cambia la correcta → lo marcado se conserva y se recalcula si acertó.
    expect(rows![1]).toMatchObject({ question: "Q2", correct_option: 1, chosen_option: 1, correct: true });
    // 3: otro enunciado → se actualiza y queda sin responder.
    expect(rows![2]).toMatchObject({ question: "Q3 reescrito", chosen_option: null, correct: null, answered_at: null });
    // El nuevo, sin responder.
    expect(rows![3]).toMatchObject({ question: "Q nuevo", options: ["x", "y"], correct_option: 1, solution: "Sol nueva", chosen_option: null, correct: null, answered_at: null });
  });

  it("CA-12: el orden de la lista es el orden de la tanda", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Uno" }, { q: "Dos" }, { q: "Tres" }];
    const set = await seedSet(a, typeId, { items });
    await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [keep(set.items[2], items[2]), keep(set.items[0], items[0]), keep(set.items[1], items[1])],
    });
    const { items: rows } = await snapshot(a, set.id);
    expect(rows!.map((r) => r.id)).toEqual([set.items[2], set.items[0], set.items[1]]);
    expect(rows!.map((r) => r.position)).toEqual([0, 1, 2]);
  });

  it("CA-12: con un título nuevo y ejercicios, cambia las dos cosas", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Uno" }];
    const set = await seedSet(a, typeId, { title: "Viejo", items });
    await call(a, "editar_practica", { practice_set_id: set.id, titulo: "  Nuevo título  ", ejercicios: [keep(set.items[0], items[0], { pista: "P" })] });
    const { set: row, items: rows } = await snapshot(a, set.id);
    expect(row!.title).toBe("Nuevo título");
    expect(rows![0]).toMatchObject({ hint: "P" });
  });

  it("CA-12: un id repetido, o de otra tanda de A o de B, da error y la tanda queda idéntica", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Q1", correct_option: 0, chosen: 0, correct: true }, { q: "Q2", correct_option: 0, chosen: 1, correct: false }];
    const set = await seedSet(a, typeId, { title: "Intacta", items });
    const otherOfA = await seedSet(a, typeId, { title: "Otra de A", items: [{ q: "Ajeno" }] });
    const typeB = await newType(b);
    const ofB = await seedSet(b, typeB.typeId, { title: "De B", items: [{ q: "De B" }] });
    const before = await snapshot(a, set.id);
    const otherBefore = await snapshot(a, otherOfA.id);
    const count = await noticeCount(a);

    const duplicated = await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [keep(set.items[0], items[0], { pista: "x" }), keep(set.items[0], items[0], { pista: "y" })],
    });
    expect(duplicated).toEqual({ error: "El ejercicio 2 repite el id de otro ejercicio" });

    const foreign = { enunciado: "Ajeno", opciones: ["a", "b", "c"], correcta: 0, solucion: "Solución" };
    for (const id of [otherOfA.items[0], ofB.items[0]]) {
      const result = await call(a, "editar_practica", {
        practice_set_id: set.id,
        titulo: "No debe cambiar",
        ejercicios: [keep(set.items[0], items[0]), { ...foreign, id }],
      });
      expect(result).toEqual({ error: "El ejercicio 2 lleva un id que no es de esta tanda" });
    }

    expect(await snapshot(a, set.id)).toEqual(before);
    expect(await snapshot(a, otherOfA.id)).toEqual(otherBefore);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-13: en una tanda de test, un ejercicio sin opciones da error y no cambia nada (ni la modalidad)", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Q1", correct_option: 0, chosen: 0, correct: true }];
    const set = await seedSet(a, typeId, { title: "Test fijo", items });
    const before = await snapshot(a, set.id);

    const result = await call(a, "editar_practica", {
      practice_set_id: set.id,
      titulo: "No debe cambiar",
      ejercicios: [keep(set.items[0], items[0]), { enunciado: "Sin opciones", solucion: "x" }],
    });
    expect(result).toEqual({ error: "El ejercicio 2 es de test: necesita opciones y el índice de la correcta" });

    const after = await snapshot(a, set.id);
    expect(after).toEqual(before);
    expect(after.set!.mode).toBe("test");
  });

  it("CA-13: en una tanda de desarrollo, las opciones que lleguen se ignoran y se conserva la respuesta", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Calcula", options: null, correct_option: null, answer: "42", correct: true }];
    const set = await seedSet(a, typeId, { mode: "desarrollo", title: "Desarrollo", items });
    await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [{ id: set.items[0], enunciado: "Calcula", opciones: ["a", "b"], correcta: 1, resultado: "43", solucion: "Pasos" }],
    });
    const { set: row, items: rows } = await snapshot(a, set.id);
    expect(row!.mode).toBe("desarrollo");
    expect(rows![0]).toMatchObject({ options: null, correct_option: null, answer: "43", correct: true });
  });
});

describe("editar: nota y estado del tipo (CA-14, CA-16)", () => {
  const AB = ["a", "b"];

  it("CA-14: tanda terminada que queda toda respondida sigue terminada, recalcula la nota y el tipo pasa a dominado", async () => {
    const { typeId } = await newType(a, { status: "practicando" });
    const title = `Terminada ${tag()}`;
    const items: SeedItem[] = [
      ...[1, 2, 3].map((n) => ({ q: `Bien ${n}`, options: AB, correct_option: 0, chosen: 0, correct: true })),
      ...[4, 5].map((n) => ({ q: `Mal ${n}`, options: AB, correct_option: 0, chosen: 1, correct: false })),
    ];
    const set = await seedSet(a, typeId, { title, items, finished_at: ANSWERED_AT, correct: 3, total: 5 });

    const result = await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: items.map((item, i) => keep(set.items[i], item, i >= 3 ? { correcta: 1 } : {})),
    });
    expect(result).toMatchObject({ terminada: true, reabierta: false, sin_responder: 0 });

    const { set: row } = await snapshot(a, set.id);
    expect(row).toMatchObject({ correct: 5, total: 5 });
    expect(time(row!.finished_at)).toBe(time(ANSWERED_AT));
    expect(await typeStatus(a, typeId)).toBe("dominado");

    expect(await notices(a, `Claude ha cambiado la tanda «${title}»`)).toEqual([
      { kind: "claude", title: `Claude ha cambiado la tanda «${title}»`, body: "No queda nada sin responder.", url: `/estudios/practica/${set.id}` },
    ]);
  });

  it("CA-14: la última tanda terminada que deja de llegar al 80 % baja el tipo a «practicando»", async () => {
    const { typeId } = await newType(a, { status: "dominado" });
    const items: SeedItem[] = Array.from({ length: 5 }, (_, n) => ({ q: `P${n}`, options: AB, correct_option: 0, chosen: 0, correct: true }));
    const set = await seedSet(a, typeId, { title: `Baja ${tag()}`, items, finished_at: ANSWERED_AT, correct: 5, total: 5 });

    await call(a, "editar_practica", { practice_set_id: set.id, ejercicios: items.map((item, i) => keep(set.items[i], item, { correcta: 1 })) });

    expect((await snapshot(a, set.id)).set).toMatchObject({ correct: 0, total: 5 });
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });

  it("CA-14: si queda algo sin responder, la tanda se reabre y el tipo no cambia de estado", async () => {
    const { typeId } = await newType(a, { status: "dominado" });
    const title = `Reabierta ${tag()}`;
    const items: SeedItem[] = [1, 2, 3].map((n) => ({ q: `P${n}`, options: AB, correct_option: 0, chosen: 0, correct: true }));
    const set = await seedSet(a, typeId, { title, items, finished_at: ANSWERED_AT, correct: 3, total: 3 });

    const result = await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [...items.map((item, i) => keep(set.items[i], item)), { enunciado: "Uno nuevo", opciones: AB, correcta: 0, solucion: "Sol" }],
    });
    expect(result).toMatchObject({ terminada: false, reabierta: true, sin_responder: 1 });

    expect((await snapshot(a, set.id)).set).toMatchObject({ finished_at: null, correct: null, total: null });
    expect(await typeStatus(a, typeId)).toBe("dominado");
    expect(await call(a, "ver_practica", { practice_set_id: set.id })).toMatchObject({ terminada: false, aciertos: 3, total: 4, sin_responder: 1 });

    expect(await notices(a, `Claude ha cambiado la tanda «${title}»`)).toEqual([
      { kind: "claude", title: `Claude ha cambiado la tanda «${title}»`, body: "Sin responder: 1 ejercicio.", url: `/estudios/practica/${set.id}` },
    ]);
  });

  it("CA-14: al borrar la respuesta de un ejercicio de una tanda terminada, también se reabre", async () => {
    const { typeId } = await newType(a, { status: "practicando" });
    const items: SeedItem[] = [1, 2].map((n) => ({ q: `P${n}`, options: AB, correct_option: 0, chosen: 0, correct: true }));
    const set = await seedSet(a, typeId, { title: `Borra ${tag()}`, items, finished_at: ANSWERED_AT, correct: 2, total: 2 });

    const result = await call(a, "editar_practica", {
      practice_set_id: set.id,
      ejercicios: [keep(set.items[0], items[0]), keep(set.items[1], items[1], { enunciado: "P2 reescrito" })],
    });
    expect(result).toMatchObject({ terminada: false, reabierta: true, sin_responder: 1 });
    expect((await snapshot(a, set.id)).set).toMatchObject({ finished_at: null, correct: null, total: null });
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });

  it("CA-14: editar una tanda terminada que no es la última no cambia el estado del tipo (DP-P7)", async () => {
    const { typeId } = await newType(a, { status: "dominado" });
    const items = (): SeedItem[] => Array.from({ length: 5 }, (_, n) => ({ q: `P${n}`, options: AB, correct_option: 0, chosen: 0, correct: true }));
    const older = await seedSet(a, typeId, { title: `Vieja ${tag()}`, items: items(), finished_at: "2026-11-20T10:00:00+00:00", correct: 5, total: 5, created_at: "2026-11-20T09:00:00+00:00" });
    await seedSet(a, typeId, { title: `Nueva ${tag()}`, items: items(), finished_at: "2026-11-25T10:00:00+00:00", correct: 5, total: 5, created_at: "2026-11-25T09:00:00+00:00" });

    await call(a, "editar_practica", { practice_set_id: older.id, ejercicios: items().map((item, i) => keep(older.items[i], item, { correcta: 1 })) });

    // La nota de la tanda vieja se recalcula, pero el tipo sigue dominado por la más nueva.
    expect((await snapshot(a, older.id)).set).toMatchObject({ correct: 0, total: 5 });
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-14: editar una tanda sin terminar no toca el estado del tipo", async () => {
    const { typeId } = await newType(a, { status: "practicando" });
    const items: SeedItem[] = [{ q: "P", options: AB, correct_option: 0, chosen: 0, correct: true }];
    const set = await seedSet(a, typeId, { title: `Abierta ${tag()}`, items });
    await call(a, "editar_practica", { practice_set_id: set.id, ejercicios: [keep(set.items[0], items[0], { pista: "x" })] });
    expect((await snapshot(a, set.id)).set).toMatchObject({ finished_at: null, correct: null, total: null });
    expect(await typeStatus(a, typeId)).toBe("practicando");
  });
});

describe("editar: solo el título y cuentas separadas (CA-15)", () => {
  it("CA-15: con solo titulo cambia el título y deja ejercicios, respuestas, nota y estado idénticos", async () => {
    const { typeId } = await newType(a, { status: "dominado" });
    const items: SeedItem[] = [
      { q: "Bien", options: ["a", "b"], correct_option: 0, chosen: 0, correct: true },
      { q: "Mal", options: ["a", "b"], correct_option: 0, chosen: 1, correct: false },
    ];
    const set = await seedSet(a, typeId, { title: "Título viejo", items, finished_at: ANSWERED_AT, correct: 1, total: 2 });
    const before = await snapshot(a, set.id);

    const result = await call(a, "editar_practica", { practice_set_id: set.id, titulo: "Título nuevo" });
    expect(result).toMatchObject({ mensaje: "Tanda cambiada y avisado al móvil.", terminada: true, reabierta: false, sin_responder: 0 });

    const after = await snapshot(a, set.id);
    expect(after.set).toEqual({ ...before.set, title: "Título nuevo" });
    expect(after.items).toEqual(before.items);
    expect(await typeStatus(a, typeId)).toBe("dominado");
  });

  it("CA-15: con solo practice_set_id no hay nada que cambiar, y no avisa", async () => {
    const { typeId } = await newType(a);
    const set = await seedSet(a, typeId, { title: "Quieta", items: [{ q: "P" }] });
    const before = await snapshot(a, set.id);
    const count = await noticeCount(a);
    expect(await call(a, "editar_practica", { practice_set_id: set.id })).toEqual({ error: "No hay nada que cambiar: manda titulo o ejercicios" });
    expect(await snapshot(a, set.id)).toEqual(before);
    expect(await noticeCount(a)).toBe(count);
  });

  it("CA-15: B no puede editar la tanda de A: error, A no cambia y no hay avisos", async () => {
    const { typeId } = await newType(a);
    const items: SeedItem[] = [{ q: "Q1", correct_option: 0, chosen: 0, correct: true }];
    const set = await seedSet(a, typeId, { title: "De A", items });
    const before = await snapshot(a, set.id);
    const counts = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(await call(b, "editar_practica", { practice_set_id: set.id, titulo: "Robada" })).toEqual({ error: "Tanda no encontrada" });
    expect(await call(b, "editar_practica", { practice_set_id: set.id, ejercicios: [keep(set.items[0], items[0], { enunciado: "Cambiado" })] })).toEqual({
      error: "Tanda no encontrada",
    });
    expect(await call(b, "editar_practica", { practice_set_id: randomUUID(), titulo: "Nada" })).toEqual({ error: "Tanda no encontrada" });

    expect(await snapshot(a, set.id)).toEqual(before);
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(counts);
  });
});
