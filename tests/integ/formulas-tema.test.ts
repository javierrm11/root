// Fórmulas del tema (spec 014): añadir y editar a mano, las dos herramientas del MCP (repetidas, ids, avisos),
// la lectura para Claude, el borrado en cascada y que cada cuenta vea solo lo suyo.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteRow } from "@/features/common/actions";
import { addFormula, deleteTopic, updateFormula } from "@/features/estudios/actions";
import { getSubjectDetail } from "@/features/estudios/queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { plural } from "@/lib/format";
import { runAsUser } from "@/lib/supabase/owner";
import { adminClient, createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("formulas-a"), createTestUser("formulas-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([a, b].map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
type Row = { id: string; topic_id: string; title: string; formula: string; explanation: string | null; position: number };

function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** El formulario de la hoja: título, fórmula y explicación. */
function form(fields: { title?: string; formula?: string; explanation?: string }) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return fd;
}

/** Asignatura y tema propios, con un título único (los avisos se buscan por título). */
async function newTopic(user: TestUser) {
  const title = `Tema ${randomUUID().slice(0, 8)}`;
  const { data: subject, error: e1 } = await user.db.from("subjects").insert({ name: `Asignatura ${title}` }).select("id").single();
  if (e1) throw e1;
  const { data: topic, error: e2 } = await user.db.from("topics").insert({ subject_id: subject.id, title }).select("id").single();
  if (e2) throw e2;
  return { subjectId: subject.id as string, topicId: topic.id as string, title };
}

/** Inserta una fórmula directamente (sin pasar por la acción). */
async function seedFormula(user: TestUser, topicId: string, fields: Partial<Row> & { title: string }) {
  const { data, error } = await user.db
    .from("topic_formulas")
    .insert({ topic_id: topicId, formula: "x", position: 0, ...fields })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

const rowsOf = async (user: TestUser, topicId: string) =>
  ((await user.db.from("topic_formulas").select("id, topic_id, title, formula, explanation, position").eq("topic_id", topicId).order("position")).data ??
    []) as Row[];

/** Los avisos que llevan a ese tema (cada test usa el suyo). */
const notices = async (user: TestUser, topicId: string) =>
  ((await user.db.from("notifications").select("kind, title, body, url").like("url", `%${topicId}%`)).data ?? []) as Array<Record<string, string>>;
const noticeCount = async (user: TestUser) => (await user.db.from("notifications").select("id", { count: "exact", head: true })).count;

const add = (user: TestUser, topicId: string, fd: FormData) => runAsUser(user.email, () => addFormula(topicId, fd));
const update = (user: TestUser, id: string, fd: FormData) => runAsUser(user.email, () => updateFormula(id, fd));

const NOTICE_BODY = "Ya las tienes en la pestaña Fórmulas del tema.";
const noticeUrl = (subjectId: string, topicId: string) => `/estudios/asignatura/${subjectId}?tema=${topicId}&apartado=formulas`;

describe("añadir y editar a mano (CA-5)", () => {
  it("CA-5: añade dos fórmulas, sin los $ y al final, y edita la primera sin tocar lo demás", async () => {
    const { topicId } = await newTopic(a);

    expect(await add(a, topicId, form({ title: "Cuadrado", formula: "$$x^2$$" }))).toBeUndefined();
    expect(await add(a, topicId, form({ title: "Fracción", formula: "\\frac{a}{b}", explanation: "a entre b" }))).toBeUndefined();

    const [first, second, ...more] = await rowsOf(a, topicId);
    expect(more).toEqual([]);
    expect(first).toMatchObject({ title: "Cuadrado", formula: "x^2", explanation: null });
    expect(second).toMatchObject({ title: "Fracción", formula: "\\frac{a}{b}", explanation: "a entre b" });
    expect(second.position).toBeGreaterThan(first.position);

    expect(await update(a, first.id, form({ title: "Cuadrado de x", formula: "$x^2$", explanation: "Se eleva al cuadrado." }))).toBeUndefined();
    const after = await rowsOf(a, topicId);
    expect(after.map((r) => r.id)).toEqual([first.id, second.id]);
    expect(after[0]).toMatchObject({ title: "Cuadrado de x", formula: "x^2", explanation: "Se eleva al cuadrado.", position: first.position });
    expect(after[1]).toEqual(second);
  });

  it("CA-5: al editar, una explicación vacía la quita", async () => {
    const { topicId } = await newTopic(a);
    await add(a, topicId, form({ title: "Con texto", formula: "y", explanation: "Algo" }));
    const [row] = await rowsOf(a, topicId);

    expect(await update(a, row.id, form({ title: "Con texto", formula: "y", explanation: "" }))).toBeUndefined();
    expect((await rowsOf(a, topicId))[0]).toMatchObject({ id: row.id, explanation: null });
  });

  it("CA-5: sin título devuelve «Escribe el título» y sin fórmula «Escribe la fórmula», y no inserta", async () => {
    const { topicId } = await newTopic(a);

    expect(await add(a, topicId, form({ title: "", formula: "x^2" }))).toEqual({ error: "Escribe el título" });
    expect(await add(a, topicId, form({ title: "   ", formula: "x^2" }))).toEqual({ error: "Escribe el título" });
    expect(await add(a, topicId, form({ title: "Sin fórmula", formula: "" }))).toEqual({ error: "Escribe la fórmula" });
    expect(await add(a, topicId, form({ title: "Solo dólares", formula: "$$ $$" }))).toEqual({ error: "Escribe la fórmula" });
    expect(await add(a, topicId, form({}))).toEqual({ error: "Escribe el título" });
    expect(await rowsOf(a, topicId)).toEqual([]);
  });

  it("CA-5: un título de 121 letras o una explicación de 601 se rechazan con su mensaje y no se inserta", async () => {
    const { topicId } = await newTopic(a);

    expect(await add(a, topicId, form({ title: "a".repeat(121), formula: "x" }))).toEqual({ error: "El título es demasiado largo (máx. 120 letras)" });
    expect(await add(a, topicId, form({ title: "Larga", formula: "x", explanation: "a".repeat(601) }))).toEqual({
      error: "La explicación es demasiado larga (máx. 600 letras)",
    });
    expect(await rowsOf(a, topicId)).toEqual([]);

    expect(await add(a, topicId, form({ title: "a".repeat(120), formula: "x", explanation: "a".repeat(600) }))).toBeUndefined();
    expect(await rowsOf(a, topicId)).toHaveLength(1);
  });

  it("CA-5: al editar, sin título o sin fórmula devuelve el mismo error y deja la fila como estaba", async () => {
    const { topicId } = await newTopic(a);
    const id = await seedFormula(a, topicId, { title: "Original", formula: "x^2", explanation: "Texto" });
    const original = (await rowsOf(a, topicId))[0];

    expect(await update(a, id, form({ title: "", formula: "x^2" }))).toEqual({ error: "Escribe el título" });
    expect(await update(a, id, form({ title: "Otro", formula: "" }))).toEqual({ error: "Escribe la fórmula" });
    expect((await rowsOf(a, topicId))[0]).toEqual(original);
  });

  it("CA-5: un tema que no existe devuelve «Tema no encontrado» y no inserta nada", async () => {
    expect(await add(a, randomUUID(), form({ title: "Huérfana", formula: "x" }))).toEqual({ error: "Tema no encontrado" });
    expect((await a.db.from("topic_formulas").select("id").eq("title", "Huérfana")).data).toEqual([]);
  });
});

describe("cuentas separadas (CA-6)", () => {
  it("CA-6: B no puede añadir, editar, borrar, leer ni guardar fórmulas en un tema de A, y no se crea ningún aviso", async () => {
    const { topicId } = await newTopic(a);
    const id = await seedFormula(a, topicId, { title: "De A", formula: "x^2", explanation: "Texto de A" });
    const original = await rowsOf(a, topicId);
    const before = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(await add(b, topicId, form({ title: "De B", formula: "y" }))).toEqual({ error: "Tema no encontrado" });
    // RLS no deja tocar la fila: la acción termina sin cambiar nada (o con «Fórmula no encontrada»).
    const edited = (await update(b, id, form({ title: "Robada", formula: "z" }))) as { error?: string } | undefined;
    if (edited) expect(edited.error).toMatch(/Fórmula no encontrada|Tema no encontrado/);
    await runAsUser(b.email, () => deleteRow("topic_formulas", id));

    expect(await call(b, "ver_formulas_tema", { topic_id: topicId })).toEqual({ error: "Tema no encontrado" });
    expect(await call(b, "guardar_formulas_tema", { topic_id: topicId, formulas: [{ titulo: "De B", formula: "y" }] })).toEqual({
      error: "Tema no encontrado",
    });
    expect(await call(a, "ver_formulas_tema", { topic_id: randomUUID() })).toEqual({ error: "Tema no encontrado" });

    expect(await rowsOf(a, topicId)).toEqual(original);
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(before);
  });

  it("CA-6: B no puede editar una fórmula de A con una id en su propio tema, y no se crea ningún aviso", async () => {
    const { topicId } = await newTopic(a);
    const id = await seedFormula(a, topicId, { title: "De A", formula: "x^2" });
    const mine = await newTopic(b);
    const before = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(await call(b, "guardar_formulas_tema", { topic_id: mine.topicId, formulas: [{ id, titulo: "Robada", formula: "z" }] })).toEqual({
      error: `Fórmula no encontrada: ${id}`,
    });
    expect(await rowsOf(a, topicId)).toMatchObject([{ id, title: "De A", formula: "x^2" }]);
    expect(await rowsOf(b, mine.topicId)).toEqual([]);
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(before);
  });

  it("CA-6: B no ve las fórmulas de A en sus consultas", async () => {
    const { topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "De A", formula: "x" });
    expect((await b.db.from("topic_formulas").select("id").eq("topic_id", topicId)).data).toEqual([]);
  });
});

describe("guardar_formulas_tema (CA-7, CA-8)", () => {
  it("CA-7: crea las nuevas distintas, edita la de la id, omite las repetidas y avisa una sola vez", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    await seedFormula(a, topicId, { title: "Existente", formula: "x^2", position: 0 });
    const editId = await seedFormula(a, topicId, { title: "Para editar", formula: "y", explanation: "Antes", position: 1 });

    const result = await call(a, "guardar_formulas_tema", {
      topic_id: topicId,
      formulas: [
        { titulo: "Repetida de la existente", formula: "$$ X^2 $$" },
        { titulo: "Nueva uno", formula: "\\frac{a}{b}", explicacion: "División" },
        { id: editId, titulo: "Editada", formula: "z", explicacion: "Corregida" },
        { titulo: "Nueva dos", formula: "a+b" },
        { titulo: "Repetida en la llamada", formula: "$$A + B$$" },
      ],
    });

    expect(result).toMatchObject({ creadas: 2, editadas: 1 });
    expect(result.mensaje).toEqual(expect.any(String));
    expect([...(result.omitidas as string[])].sort()).toEqual(["Repetida de la existente", "Repetida en la llamada"]);
    expect(result).not.toHaveProperty("error");

    const rows = await rowsOf(a, topicId);
    expect(rows.map((r) => r.title)).toEqual(["Existente", "Editada", "Nueva uno", "Nueva dos"]);
    expect(rows[1]).toMatchObject({ id: editId, formula: "z", explanation: "Corregida", position: 1 });
    expect(rows[2]).toMatchObject({ formula: "\\frac{a}{b}", explanation: "División" });
    expect(rows[2].position).toBeGreaterThan(rows[1].position);
    expect(rows[3].position).toBeGreaterThan(rows[2].position);

    const noticeTitle = `Claude ha actualizado las fórmulas de «${title}»`;
    expect(await notices(a, topicId)).toEqual([{ kind: "claude", title: noticeTitle, body: NOTICE_BODY, url: noticeUrl(subjectId, topicId) }]);
  });

  it("CA-7: si solo crea, el aviso dice «ha añadido N fórmula(s) a «T»»", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    const result = await call(a, "guardar_formulas_tema", {
      topic_id: topicId,
      formulas: [
        { titulo: "Una", formula: "a" },
        { titulo: "Dos", formula: "b" },
      ],
    });
    expect(result).toMatchObject({ creadas: 2, editadas: 0, omitidas: [] });

    const noticeTitle = `Claude ha añadido ${plural(2, "fórmula")} a «${title}»`;
    expect(await notices(a, topicId)).toEqual([{ kind: "claude", title: noticeTitle, body: NOTICE_BODY, url: noticeUrl(subjectId, topicId) }]);
  });

  it("CA-7: si solo edita, el aviso dice «ha corregido N fórmula(s) de «T»»", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    const id = await seedFormula(a, topicId, { title: "Mala", formula: "x^" });
    const result = await call(a, "guardar_formulas_tema", { topic_id: topicId, formulas: [{ id, titulo: "Buena", formula: "x^2" }] });
    expect(result).toMatchObject({ creadas: 0, editadas: 1, omitidas: [] });
    expect(await rowsOf(a, topicId)).toMatchObject([{ id, title: "Buena", formula: "x^2" }]);

    const noticeTitle = `Claude ha corregido ${plural(1, "fórmula")} de «${title}»`;
    expect(await notices(a, topicId)).toEqual([{ kind: "claude", title: noticeTitle, body: NOTICE_BODY, url: noticeUrl(subjectId, topicId) }]);
  });

  it("CA-7: si todas son repetidas no guarda nada ni avisa, y las devuelve en omitidas", async () => {
    const { topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "Existente", formula: "a+b" });

    const result = await call(a, "guardar_formulas_tema", { topic_id: topicId, formulas: [{ titulo: "Otra vez", formula: "$$ A + B $$" }] });
    expect(result).toMatchObject({ creadas: 0, editadas: 0, omitidas: ["Otra vez"] });
    expect(await rowsOf(a, topicId)).toHaveLength(1);
    expect(await notices(a, topicId)).toEqual([]);
  });

  it("CA-7: Claude nunca borra: lo que no manda se queda", async () => {
    const { topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "A mano", formula: "x", position: 0 });
    await call(a, "guardar_formulas_tema", { topic_id: topicId, formulas: [{ titulo: "De Claude", formula: "y" }] });
    expect((await rowsOf(a, topicId)).map((r) => r.title)).toEqual(["A mano", "De Claude"]);
  });

  it("CA-8: con una id válida y otra inexistente da error, no cambia nada (ni la válida) y no avisa", async () => {
    const { topicId } = await newTopic(a);
    const valid = await seedFormula(a, topicId, { title: "Original", formula: "x^2", explanation: "Texto" });
    const ghost = randomUUID();
    const original = await rowsOf(a, topicId);

    const result = await call(a, "guardar_formulas_tema", {
      topic_id: topicId,
      formulas: [
        { id: valid, titulo: "Cambiada", formula: "q" },
        { id: ghost, titulo: "Fantasma", formula: "w" },
        { titulo: "Nueva", formula: "e" },
      ],
    });
    expect(result).toEqual({ error: `Fórmula no encontrada: ${ghost}` });
    expect(await rowsOf(a, topicId)).toEqual(original);
    expect(await notices(a, topicId)).toEqual([]);
  });

  it("CA-8: la id de una fórmula de otro tema (aunque sea del mismo usuario) tampoco vale", async () => {
    const mine = await newTopic(a);
    const otherTopic = await newTopic(a);
    const foreign = await seedFormula(a, otherTopic.topicId, { title: "De otro tema", formula: "x" });

    const result = await call(a, "guardar_formulas_tema", { topic_id: mine.topicId, formulas: [{ id: foreign, titulo: "Movida", formula: "y" }] });
    expect(result).toEqual({ error: `Fórmula no encontrada: ${foreign}` });
    expect(await rowsOf(a, otherTopic.topicId)).toMatchObject([{ id: foreign, title: "De otro tema", formula: "x" }]);
    expect(await rowsOf(a, mine.topicId)).toEqual([]);
    expect(await notices(a, mine.topicId)).toEqual([]);
  });
});

describe("ver_formulas_tema (CA-9)", () => {
  it("CA-9: devuelve las fórmulas en orden con id, titulo, formula y explicacion, y los archivos del tema", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    // Se guardan al revés: manda `position`.
    const second = await seedFormula(a, topicId, { title: "Segunda", formula: "b^2", position: 1 });
    const first = await seedFormula(a, topicId, { title: "Primera", formula: "a^2", explanation: "Texto de la primera", position: 0 });
    const { data: file, error } = await a.db
      .from("study_files")
      .insert({
        subject_id: subjectId,
        topic_id: topicId,
        name: "Teoría.pdf",
        kind: "teoria",
        storage_path: `${a.id}/subjects/${subjectId}/${randomUUID()}.pdf`,
        mime_type: "application/pdf",
        content_md: "--- Página 1 ---\nTexto",
        content_source: "pdf",
      })
      .select("id")
      .single();
    if (error) throw error;

    const out = await call(a, "ver_formulas_tema", { topic_id: topicId });
    expect(out.tema).toBe(title);
    expect(out.asignatura).toBe(`Asignatura ${title}`);
    expect(out.formulas).toEqual([
      { id: first, titulo: "Primera", formula: "a^2", explicacion: "Texto de la primera" },
      { id: second, titulo: "Segunda", formula: "b^2", explicacion: null },
    ]);
    expect(out.archivos).toEqual([{ id: file.id, nombre: "Teoría.pdf", tipo: "teoria", estado: null, leido: true }]);
    expect(JSON.stringify(out)).not.toContain("--- Página 1 ---");
  });

  it("CA-9: en un tema sin fórmulas, formulas es []", async () => {
    const { topicId } = await newTopic(a);
    const out = await call(a, "ver_formulas_tema", { topic_id: topicId });
    expect(out).toMatchObject({ formulas: [], archivos: [] });
    expect(out).not.toHaveProperty("error");
  });

  it("CA-9: solo lee: no cambia nada ni avisa", async () => {
    const { topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "Una", formula: "x" });
    const before = await rowsOf(a, topicId);
    await call(a, "ver_formulas_tema", { topic_id: topicId });
    expect(await rowsOf(a, topicId)).toEqual(before);
    expect(await notices(a, topicId)).toEqual([]);
  });

  it("CA-9: la ficha de la asignatura lleva las fórmulas de cada tema, en orden", async () => {
    const { subjectId, topicId } = await newTopic(a);
    const { data: other } = await a.db.from("topics").insert({ subject_id: subjectId, title: "Otro tema", position: 1 }).select("id").single();
    await seedFormula(a, topicId, { title: "Segunda", formula: "b", position: 1 });
    await seedFormula(a, topicId, { title: "Primera", formula: "a", position: 0 });

    type WithFormulas = { topics: Array<{ id: string; formulas: Array<{ title: string; formula: string; explanation: string | null }> }> };
    const detail = (await runAsUser(a.email, () => getSubjectDetail(subjectId))) as unknown as WithFormulas;
    const byTopic = new Map(detail.topics.map((t) => [t.id, t.formulas]));
    expect(byTopic.get(topicId)?.map((f) => f.title)).toEqual(["Primera", "Segunda"]);
    expect(byTopic.get(other!.id)).toEqual([]);
  });
});

describe("borrado (CA-10)", () => {
  const countOf = async (topicId: string) =>
    (await adminClient().from("topic_formulas").select("id", { count: "exact", head: true }).eq("topic_id", topicId)).count;

  it("CA-10: al borrar el tema no queda ninguna de sus fórmulas", async () => {
    const { topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "Una", formula: "x", position: 0 });
    await seedFormula(a, topicId, { title: "Dos", formula: "y", position: 1 });
    expect(await countOf(topicId)).toBe(2);

    expect(await runAsUser(a.email, () => deleteTopic(topicId))).toBeUndefined();
    expect(await countOf(topicId)).toBe(0);
  });

  it("CA-10: al borrar la asignatura tampoco queda ninguna", async () => {
    const { subjectId, topicId } = await newTopic(a);
    await seedFormula(a, topicId, { title: "Una", formula: "x" });

    const { error } = await a.db.from("subjects").delete().eq("id", subjectId);
    expect(error).toBeNull();
    expect(await countOf(topicId)).toBe(0);
  });

  it("CA-10: borrar una fórmula con deleteRow quita solo esa", async () => {
    const { topicId } = await newTopic(a);
    const keep = await seedFormula(a, topicId, { title: "Se queda", formula: "x", position: 0 });
    const drop = await seedFormula(a, topicId, { title: "Se va", formula: "y", position: 1 });

    expect(await runAsUser(a.email, () => deleteRow("topic_formulas", drop))).toBeUndefined();
    expect((await rowsOf(a, topicId)).map((r) => r.id)).toEqual([keep]);
  });
});
