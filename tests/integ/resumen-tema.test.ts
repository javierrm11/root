// Resumen del tema escrito por Claude (spec 011): guardar y leer por MCP, avisos, figuras citadas,
// permisos y que el texto no salga en las lecturas que no lo necesitan.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getSubjectDetail } from "@/features/estudios/queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { addDays, todayISO } from "@/lib/dates";
import { runAsUser } from "@/lib/supabase/owner";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
const extra: TestUser[] = [];
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("resumen-a"), createTestUser("resumen-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([a, b, ...extra].map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;

function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** Asignatura y tema propios, con un título único (los avisos se buscan por título). */
async function newTopic(user: TestUser, fields: Record<string, unknown> = {}) {
  const title = `Tema ${randomUUID().slice(0, 8)}`;
  const { data: subject, error: e1 } = await user.db.from("subjects").insert({ name: `Asignatura ${title}` }).select("id").single();
  if (e1) throw e1;
  const { data: topic, error: e2 } = await user.db
    .from("topics")
    .insert({ subject_id: subject.id, title, ...fields })
    .select("id")
    .single();
  if (e2) throw e2;
  return { subjectId: subject.id as string, topicId: topic.id as string, title };
}

const readTopic = async (user: TestUser, id: string) =>
  (await user.db.from("topics").select("summary, summary_at").eq("id", id).single()).data as { summary: string | null; summary_at: string | null };

const notices = async (user: TestUser, title: string) =>
  ((await user.db.from("notifications").select("kind, title, body, url").eq("title", title)).data ?? []) as Array<Record<string, string>>;

const noticeCount = async (user: TestUser) => (await user.db.from("notifications").select("id", { count: "exact", head: true })).count;

const drawing = (text: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><circle cx="30" cy="50" r="20" fill="none" stroke="black"/><text x="70" y="60" font-size="30">${text}</text></svg>`;

const SAVED = "Resumen guardado y avisado al móvil.";
const missingNotice = (ids: string) =>
  `Estas figuras no existen y saldrán como texto: ${ids}. Guárdalas con guardar_figura_recorte o guardar_figura_dibujo (con topic_id) y vuelve a guardar el resumen.`;

describe("guardar_resumen_tema (CA-5, CA-8)", () => {
  it("CA-5: guarda, sustituye y avisa: «ha resumido» la primera vez y «ha actualizado» la segunda", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    const url = `/estudios/asignatura/${subjectId}?tema=${topicId}&apartado=resumen`;

    expect(await call(a, "guardar_resumen_tema", { topic_id: topicId, resumen: "uno" })).toEqual({ mensaje: SAVED });
    const first = await readTopic(a, topicId);
    expect(first.summary).toBe("uno");
    expect(first.summary_at).not.toBeNull();
    expect(await notices(a, `Claude ha resumido «${title}»`)).toEqual([
      { kind: "claude", title: `Claude ha resumido «${title}»`, body: "Ya lo tienes en la pestaña Resumen del tema.", url },
    ]);

    expect(await call(a, "guardar_resumen_tema", { topic_id: topicId, resumen: "dos" })).toEqual({ mensaje: SAVED });
    const second = await readTopic(a, topicId);
    expect(second.summary).toBe("dos");
    expect(new Date(second.summary_at!).getTime()).toBeGreaterThanOrEqual(new Date(first.summary_at!).getTime());
    expect(await notices(a, `Claude ha actualizado el resumen de «${title}»`)).toEqual([
      { kind: "claude", title: `Claude ha actualizado el resumen de «${title}»`, body: "Ya lo tienes en la pestaña Resumen del tema.", url },
    ]);
    expect(await notices(a, `Claude ha resumido «${title}»`)).toHaveLength(1);
  });

  it("CA-5: guarda el texto sin los espacios de los extremos", async () => {
    const { topicId } = await newTopic(a);
    await call(a, "guardar_resumen_tema", { topic_id: topicId, resumen: "  ## Apartado\n\nTexto  \n" });
    expect((await readTopic(a, topicId)).summary).toBe("## Apartado\n\nTexto");
  });

  it("CA-8: si cita una figura que no existe, guarda igual y avisa solo de esa", async () => {
    const { topicId } = await newTopic(a);
    const type = await insertMinimal(a.db, "exercise_types");
    const figure = await call(a, "guardar_figura_dibujo", { exercise_type_id: type.id, svg: drawing("A"), descripcion: "Existe" });
    const missing = randomUUID();
    const text = `## Apartado\n\n${figure.markdown}\n\n![Perdida](figura:${missing})`;

    const result = await call(a, "guardar_resumen_tema", { topic_id: topicId, resumen: text });
    expect(result).toEqual({ mensaje: SAVED, aviso: missingNotice(missing) });
    expect(result.aviso).not.toContain(figure.id as string);
    expect((await readTopic(a, topicId)).summary).toBe(text);
  });
});

describe("cuentas separadas (CA-6)", () => {
  it("CA-6: B no puede leer ni guardar el resumen de un tema de A, y no se crea ningún aviso", async () => {
    const { topicId } = await newTopic(a, { summary: "Resumen de A", summary_at: "2026-12-01T10:00:00Z" });
    const before = { a: await noticeCount(a), b: await noticeCount(b) };

    expect(await call(b, "guardar_resumen_tema", { topic_id: topicId, resumen: "Lo de B" })).toEqual({ error: "Tema no encontrado" });
    expect(await call(b, "ver_resumen_tema", { topic_id: topicId })).toEqual({ error: "Tema no encontrado" });
    expect(await call(a, "ver_resumen_tema", { topic_id: randomUUID() })).toEqual({ error: "Tema no encontrado" });

    expect((await readTopic(a, topicId)).summary).toBe("Resumen de A");
    expect({ a: await noticeCount(a), b: await noticeCount(b) }).toEqual(before);
  });
});

describe("ver_resumen_tema (CA-7)", () => {
  it("CA-7: devuelve el resumen, sus figuras (citadas o no), los archivos y los contenidos del tema", async () => {
    const { subjectId, topicId, title } = await newTopic(a);
    const cited = await call(a, "guardar_figura_dibujo", { topic_id: topicId, svg: drawing("1"), descripcion: "Citada" });
    const unused = await call(a, "guardar_figura_dibujo", { topic_id: topicId, svg: drawing("2"), descripcion: "Sin citar" });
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
    await a.db.from("topic_contents").insert([
      { topic_id: topicId, title: "Definición", position: 0 },
      { topic_id: topicId, title: "Recorridos", position: 1 },
    ]);
    const summary = `## Árboles\n\n${cited.markdown}`;
    await a.db.from("topics").update({ summary, summary_at: "2026-12-03T10:00:00Z" }).eq("id", topicId);

    const out = await call(a, "ver_resumen_tema", { topic_id: topicId });
    expect(out.tema).toBe(title);
    expect(out.asignatura).toBe(`Asignatura ${title}`);
    expect(out.resumen).toBe(summary);
    expect(new Date(out.actualizado as string).toISOString()).toBe("2026-12-03T10:00:00.000Z");
    expect(out.figuras).toHaveLength(2);
    expect(out.figuras).toEqual(
      expect.arrayContaining([
        { id: cited.id, descripcion: "Citada", markdown: `![Citada](figura:${cited.id})`, en_el_resumen: true },
        { id: unused.id, descripcion: "Sin citar", markdown: `![Sin citar](figura:${unused.id})`, en_el_resumen: false },
      ]),
    );
    expect(out.archivos).toEqual([{ id: file.id, nombre: "Teoría.pdf", tipo: "teoria", estado: null, leido: true }]);
    expect(out.contenidos).toEqual(["Definición", "Recorridos"]);
    expect(JSON.stringify(out)).not.toContain("--- Página 1 ---");
  });

  it("CA-7: en un tema sin resumen, resumen y actualizado son null", async () => {
    const { topicId } = await newTopic(a);
    const out = await call(a, "ver_resumen_tema", { topic_id: topicId });
    expect(out).toMatchObject({ resumen: null, actualizado: null, figuras: [], archivos: [], contenidos: [] });
  });
});

describe("el texto del resumen solo sale donde hace falta (CA-12)", () => {
  it("CA-12: asignatura dice si hay resumen y resumen_de_hoy no lleva el texto", async () => {
    const user = await createTestUser("resumen-hoy");
    extra.push(user);
    const { subjectId, topicId } = await newTopic(user, { summary: "Lo esencial: MARCA-011 aquí.", summary_at: "2026-12-03T10:00:00Z" });
    const { error } = await user.db.from("exams").insert({ subject_id: subjectId, exam_date: addDays(todayISO(), 5) });
    if (error) throw error;

    const today = await call(user, "resumen_de_hoy", {});
    expect((today.priority as Array<{ id: string }>).map((p) => p.id), "el tema sale en «Toca estudiar»").toContain(topicId);
    expect(JSON.stringify(today)).not.toContain("MARCA-011");

    const subject = await call(user, "asignatura", { subject_id: subjectId });
    expect(JSON.stringify(subject)).not.toContain("MARCA-011");
    const [topic] = subject.temas as Array<Record<string, unknown>>;
    expect(topic).not.toHaveProperty("resumen");
    expect(topic.tiene_resumen).toBe(true);
    expect(new Date(topic.resumen_actualizado as string).toISOString()).toBe("2026-12-03T10:00:00.000Z");
  });

  it("CA-12: un tema sin resumen sale con tiene_resumen false y resumen_actualizado null", async () => {
    const { subjectId } = await newTopic(a);
    const subject = await call(a, "asignatura", { subject_id: subjectId });
    const [topic] = subject.temas as Array<Record<string, unknown>>;
    expect(topic).toMatchObject({ tiene_resumen: false, resumen_actualizado: null });
    expect(topic).not.toHaveProperty("resumen");
  });
});

describe("figuras citadas por el resumen (CA-14)", () => {
  it("CA-14: la ficha firma las figuras propias que cita (del tema o de un tipo), no las ajenas, y no falla con figura:no-es-uuid", async () => {
    const { subjectId, topicId } = await newTopic(a);
    const { data: type } = await a.db.from("exercise_types").insert({ topic_id: topicId, name: "Kruskal" }).select("id").single();
    const ofTopic = await call(a, "guardar_figura_dibujo", { topic_id: topicId, svg: drawing("T"), descripcion: "Del tema" });
    const ofType = await call(a, "guardar_figura_dibujo", { exercise_type_id: type!.id, svg: drawing("X"), descripcion: "Del tipo" });
    const typeOfB = await insertMinimal(b.db, "exercise_types");
    const ofB = await call(b, "guardar_figura_dibujo", { exercise_type_id: typeOfB.id, svg: drawing("B"), descripcion: "De B" });
    const text = [ofTopic.markdown, ofType.markdown, ofB.markdown, "![Rota](figura:no-es-uuid)"].join("\n\n");
    await a.db.from("topics").update({ summary: text, summary_at: new Date().toISOString() }).eq("id", topicId);

    /** Lo que el plan fija que devuelve además getSubjectDetail. */
    type WithFigures = Awaited<ReturnType<typeof getSubjectDetail>> & { summaryFigures: Record<string, string> };
    const detail = (await runAsUser(a.email, () => getSubjectDetail(subjectId))) as WithFigures;
    expect(detail.summaryFigures).toBeDefined();
    expect(Object.keys(detail.summaryFigures).sort()).toEqual([ofTopic.id as string, ofType.id as string].sort());
    for (const url of Object.values(detail.summaryFigures)) expect(url).toMatch(/^https?:\/\//);

    const result = await call(a, "guardar_resumen_tema", { topic_id: topicId, resumen: text });
    expect(result).toEqual({ mensaje: SAVED, aviso: missingNotice(ofB.id as string) });
    expect(result.aviso).not.toContain("no-es-uuid");
    expect((await readTopic(a, topicId)).summary).toBe(text);
  });
});
