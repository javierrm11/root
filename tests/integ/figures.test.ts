// Figuras de Claude (spec 004): ver una página, recortar, dibujar, permisos y borrado.
import { readFileSync } from "node:fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteExerciseType, deleteSubject } from "@/features/estudios/actions";
import { figureUrls } from "@/features/estudios/figures";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import type { Db } from "@/lib/supabase/server";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
let fileId: string;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("fig-a"), createTestUser("fig-b")]);
  const subject = await insertMinimal(a.db, "subjects");
  const path = `${a.id}/subjects/${subject.id}/boletin.pdf`;
  const pdf = readFileSync("tests/e2e/fixtures/boletin.pdf");
  await a.db.storage.from(FILES_BUCKET).upload(path, pdf, { contentType: "application/pdf" });
  const { data, error } = await a.db
    .from("study_files")
    .insert({ subject_id: subject.id, name: "boletin.pdf", storage_path: path, mime_type: "application/pdf" })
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

/** Píxeles oscuros de un PNG: sirve para saber que se ha pintado algo. */
async function darkPixels(png: Buffer) {
  const image = await loadImage(png);
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] < 128 && data[i + 3] > 128) dark++;
  return { dark, width: image.width, height: image.height };
}

async function stored(user: TestUser, id: string) {
  const { data: row } = await user.db.from("study_figures").select("storage_path").eq("id", id).single();
  const { data } = await user.db.storage.from(FILES_BUCKET).download(row!.storage_path);
  return { path: row!.storage_path as string, png: Buffer.from(await data!.arrayBuffer()) };
}

const files = async (user: TestUser) =>
  ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/figuras`)).data ?? []).map((f) => f.name);

const drawing = (text: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><circle cx="30" cy="50" r="20" fill="none" stroke="black"/><text x="70" y="60" font-family="Arial" font-size="30">${text}</text></svg>`;

describe("ver_pagina (CA-1, CA-2)", () => {
  it("devuelve la página como PNG con el texto pintado", async () => {
    const result = await call(a, "ver_pagina", { file_id: fileId, pagina: 1 });
    expect(result.text).toContain("página 1 de 1");
    const image = result.imagen as { data: string; mimeType: string };
    expect(image.mimeType).toBe("image/png");
    const info = await darkPixels(Buffer.from(image.data, "base64"));
    expect(info.dark).toBeGreaterThan(500);
    expect(Math.max(info.width, info.height)).toBeLessThanOrEqual(1000);
  });

  it("falla con un archivo ajeno o una página que no existe", async () => {
    await expect(call(b, "ver_pagina", { file_id: fileId, pagina: 1 })).rejects.toThrow("Archivo no encontrado");
    await expect(call(a, "ver_pagina", { file_id: fileId, pagina: 3 })).rejects.toThrow("tiene 1 páginas");
  });
});

describe("guardar figuras (CA-3, CA-5, CA-9, CA-10)", () => {
  it("recorta una figura del boletín", async () => {
    const type = await insertMinimal(a.db, "exercise_types");
    const result = await call(a, "guardar_figura_recorte", {
      exercise_type_id: type.id,
      file_id: fileId,
      pagina: 1,
      recorte: { x: 0, y: 0, ancho: 1, alto: 0.4 },
      descripcion: "Enunciados",
    });
    expect(result.markdown).toBe(`![Enunciados](figura:${result.id})`);
    const { path, png } = await stored(a, result.id as string);
    expect(path).toBe(`${a.id}/figuras/${result.id}.png`);
    const info = await darkPixels(png);
    expect(info.dark).toBeGreaterThan(500);
    expect(info.width).toBeGreaterThan(info.height);
  });

  it("convierte un dibujo, con su texto", async () => {
    const type = await insertMinimal(a.db, "exercise_types");
    const draw = async (text: string) => {
      const r = await call(a, "guardar_figura_dibujo", { exercise_type_id: type.id, svg: drawing(text), descripcion: "Nodo" });
      return darkPixels((await stored(a, r.id as string)).png);
    };
    const empty = await draw("");
    const withText = await draw("ABC αβ");
    expect(empty.dark).toBeGreaterThan(0);
    expect(withText.dark).toBeGreaterThan(empty.dark + 200);
  });

  it("B no puede usar, ver ni borrar las figuras de A", async () => {
    const type = await insertMinimal(a.db, "exercise_types");
    await expect(
      call(b, "guardar_figura_dibujo", { exercise_type_id: type.id, svg: drawing("x"), descripcion: "Ajena" }),
    ).rejects.toThrow("Tipo de ejercicio no encontrado");
    expect(await files(b)).toEqual([]);
    const mine = await call(a, "guardar_figura_dibujo", { exercise_type_id: type.id, svg: drawing("y"), descripcion: "Mía" });
    const { path } = await stored(a, mine.id as string);
    expect(await runAsUser(b.email, () => figureUrls(b.db as unknown as Db, type.id))).toEqual({});
    expect((await b.db.storage.from(FILES_BUCKET).download(path)).error).not.toBeNull();
    expect((await b.db.from("study_figures").delete().eq("id", mine.id as string).select("id")).data).toEqual([]);
  });

  it("al borrar el tipo o la asignatura se borran sus archivos", async () => {
    const user = await createTestUser("fig-del");
    try {
      const subject = await insertMinimal(user.db, "subjects");
      const { data: topic } = await user.db.from("topics").insert({ subject_id: subject.id, title: "T" }).select("id").single();
      const newType = async () =>
        (await user.db.from("exercise_types").insert({ topic_id: topic!.id, name: "X" }).select("id").single()).data!.id as string;
      const [first, second] = [await newType(), await newType()];
      for (const type of [first, second]) {
        await call(user, "guardar_figura_dibujo", { exercise_type_id: type, svg: drawing("z"), descripcion: "F" });
      }
      expect(await files(user)).toHaveLength(2);
      await expect(runAsUser(user.email, () => deleteExerciseType(first))).rejects.toBeTruthy(); // redirect
      expect(await files(user)).toHaveLength(1);
      await expect(runAsUser(user.email, () => deleteSubject(subject.id))).rejects.toBeTruthy(); // redirect
      expect(await files(user)).toEqual([]);
    } finally {
      await deleteTestUser(user);
    }
  });
});
