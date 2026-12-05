// Figuras colgadas de un tema, para su resumen (spec 011): recorte y dibujo con topic_id,
// «uno de los dos» antes de cargar nada, el check de la base de datos y el borrado de sus archivos.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteExerciseType, deleteSubject, deleteTopic } from "@/features/estudios/actions";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
let subjectId: string;
let topicId: string;
let fileId: string;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("figtema-a"), createTestUser("figtema-b")]);
  const subject = await insertMinimal(a.db, "subjects");
  subjectId = subject.id;
  const { data: topic, error: topicError } = await a.db.from("topics").insert({ subject_id: subjectId, title: "Grafos" }).select("id").single();
  if (topicError) throw topicError;
  topicId = topic.id;
  const path = `${a.id}/subjects/${subjectId}/boletin.pdf`;
  const pdf = readFileSync("tests/e2e/fixtures/boletin.pdf");
  await a.db.storage.from(FILES_BUCKET).upload(path, pdf, { contentType: "application/pdf" });
  const { data, error } = await a.db
    .from("study_files")
    .insert({ subject_id: subjectId, topic_id: topicId, name: "boletin.pdf", storage_path: path, mime_type: "application/pdf" })
    .select("id")
    .single();
  if (error) throw error;
  fileId = data.id;
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name)!;
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Record<string, unknown>>;
}

const files = async (user: TestUser) =>
  ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/figuras`)).data ?? []).map((f) => f.name).sort();

const rows = async (user: TestUser) => (await user.db.from("study_figures").select("id", { count: "exact", head: true })).count;

const drawing = (text: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><circle cx="30" cy="50" r="20" fill="none" stroke="black"/><text x="70" y="60" font-size="30">${text}</text></svg>`;

const crop = { pagina: 1, recorte: { x: 0, y: 0, ancho: 1, alto: 0.4 } };
const ONE_OF_TWO = "Indica exercise_type_id o topic_id (uno de los dos)";

describe("figuras del tema (CA-9)", () => {
  it("CA-9: recorta y dibuja figuras colgadas del tema", async () => {
    const cropped = await call(a, "guardar_figura_recorte", { topic_id: topicId, file_id: fileId, ...crop, descripcion: "Enunciados" });
    const drawn = await call(a, "guardar_figura_dibujo", { topic_id: topicId, svg: drawing("T"), descripcion: "Esquema" });

    for (const [result, description] of [
      [cropped, "Enunciados"],
      [drawn, "Esquema"],
    ] as const) {
      expect(result.markdown).toBe(`![${description}](figura:${result.id})`);
      const { data: row } = await a.db.from("study_figures").select("topic_id, exercise_type_id, storage_path").eq("id", result.id as string).single();
      expect(row).toEqual({ topic_id: topicId, exercise_type_id: null, storage_path: `${a.id}/figuras/${result.id}.png` });
      const { data: png, error } = await a.db.storage.from(FILES_BUCKET).download(row!.storage_path);
      expect(error).toBeNull();
      expect(png!.size).toBeGreaterThan(0);
    }
  });

  it("CA-9: con los dos ids, sin ninguno o con un tema ajeno o inexistente falla sin dejar fila ni archivo", async () => {
    const { data: type } = await a.db.from("exercise_types").insert({ topic_id: topicId, name: "Kruskal" }).select("id").single();
    const before = { a: { rows: await rows(a), files: await files(a) }, b: { rows: await rows(b), files: await files(b) } };

    await expect(
      call(a, "guardar_figura_dibujo", { exercise_type_id: type!.id, topic_id: topicId, svg: drawing("x"), descripcion: "Dos" }),
    ).rejects.toThrow(ONE_OF_TWO);
    await expect(
      call(a, "guardar_figura_recorte", { exercise_type_id: type!.id, topic_id: topicId, file_id: fileId, ...crop, descripcion: "Dos" }),
    ).rejects.toThrow(ONE_OF_TWO);
    await expect(call(a, "guardar_figura_dibujo", { svg: drawing("x"), descripcion: "Ninguno" })).rejects.toThrow(ONE_OF_TWO);
    await expect(call(b, "guardar_figura_dibujo", { topic_id: topicId, svg: drawing("x"), descripcion: "Ajena" })).rejects.toThrow(
      "Tema no encontrado",
    );
    await expect(
      call(b, "guardar_figura_recorte", { topic_id: topicId, file_id: fileId, ...crop, descripcion: "Ajena" }),
    ).rejects.toThrow("Tema no encontrado");
    await expect(call(a, "guardar_figura_dibujo", { topic_id: randomUUID(), svg: drawing("x"), descripcion: "No existe" })).rejects.toThrow(
      "Tema no encontrado",
    );

    expect({ a: { rows: await rows(a), files: await files(a) }, b: { rows: await rows(b), files: await files(b) } }).toEqual(before);
  });

  it("CA-9: sin ningún id, el recorte falla por eso antes de buscar el archivo", async () => {
    const result = call(a, "guardar_figura_recorte", { file_id: randomUUID(), ...crop, descripcion: "Sin dueño" });
    await expect(result).rejects.toThrow(ONE_OF_TWO);
    await expect(result).rejects.not.toThrow("Archivo no encontrado");
  });
});

describe("la base de datos (CA-10)", () => {
  it("CA-10: cada figura es de un tipo de ejercicio o de un tema, nunca de los dos ni de ninguno", async () => {
    const type = await insertMinimal(a.db, "exercise_types");
    const topic = await insertMinimal(a.db, "topics");
    const insert = async (owner: Record<string, string>) =>
      (await a.db.from("study_figures").insert({ ...owner, storage_path: `x/${randomUUID()}.png`, description: "F", source: "dibujo" })).error;

    expect(await insert({ exercise_type_id: type.id })).toBeNull();
    expect(await insert({ topic_id: topic.id })).toBeNull();
    // 23514: check_violation (study_figures_one_owner), no otro error.
    expect(await insert({ exercise_type_id: type.id, topic_id: topic.id })).toMatchObject({ code: "23514" });
    expect(await insert({})).toMatchObject({ code: "23514" });
  });
});

describe("borrado (CA-11)", () => {
  it("CA-11: borrar el tipo deja las del tema; borrar el tema o la asignatura se lleva las de sus temas", async () => {
    const user = await createTestUser("figtema-del");
    try {
      const subject = await insertMinimal(user.db, "subjects");
      const newTopic = async (title: string) =>
        (await user.db.from("topics").insert({ subject_id: subject.id, title }).select("id").single()).data!.id as string;
      const [first, second] = [await newTopic("Uno"), await newTopic("Dos")];
      const { data: type } = await user.db.from("exercise_types").insert({ topic_id: first, name: "X" }).select("id").single();

      const ofFirst = await call(user, "guardar_figura_dibujo", { topic_id: first, svg: drawing("1"), descripcion: "Tema 1" });
      const ofType = await call(user, "guardar_figura_dibujo", { exercise_type_id: type!.id, svg: drawing("X"), descripcion: "Tipo" });
      const ofSecond = await call(user, "guardar_figura_dibujo", { topic_id: second, svg: drawing("2"), descripcion: "Tema 2" });
      const png = (figure: Record<string, unknown>) => `${figure.id}.png`;
      expect(await files(user)).toEqual([png(ofFirst), png(ofType), png(ofSecond)].sort());

      await expect(runAsUser(user.email, () => deleteExerciseType(type!.id))).rejects.toBeTruthy(); // redirect
      expect(await files(user)).toEqual([png(ofFirst), png(ofSecond)].sort());

      expect(await runAsUser(user.email, () => deleteTopic(first))).toBeUndefined();
      expect(await files(user)).toEqual([png(ofSecond)]);

      await expect(runAsUser(user.email, () => deleteSubject(subject.id))).rejects.toBeTruthy(); // redirect
      expect(await files(user)).toEqual([]);
    } finally {
      await deleteTestUser(user);
    }
  });
});
