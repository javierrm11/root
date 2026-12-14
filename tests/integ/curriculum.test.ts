// Currículum (spec 013): subir, cambiar y borrar el CV, las tres herramientas del MCP, la pantalla y los permisos.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { deleteRow } from "@/features/common/actions";
import { deleteResume, saveResume } from "@/features/curriculum/actions";
import { NOT_PDF, NO_RESUME, UNREADABLE_PDF } from "@/features/curriculum/input";
import { getResumeScreen } from "@/features/curriculum/queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

// Cada test usa su usuario: solo hay un CV por cuenta.
const users: TestUser[] = [];
async function newUser() {
  const user = await createTestUser("cv");
  users.push(user);
  await quietOff(user);
  return user;
}
afterAll(async () => {
  await Promise.all(users.map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
const PDF = readFileSync("tests/e2e/fixtures/boletin.pdf");

/** PDF válido de una página en blanco, como un escaneado: no tiene texto. */
function blankPdf() {
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>"];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj${object}endobj\n`;
    return at;
  });
  const xref = pdf.length;
  const entries = offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `xref\n0 4\n0000000000 65535 f \n${entries}trailer<</Size 4/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

function call(user: TestUser, name: string, args: Record<string, unknown> = {}) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** Sube el archivo como lo hace el navegador y devuelve el formulario que recibe la acción. */
async function upload(user: TestUser, { bytes = PDF, folder = "curriculum", name = "cv.pdf", mime = "application/pdf" } = {}) {
  const path = `${user.id}/${folder}/${randomUUID()}-${name}`;
  const { error } = await user.db.storage.from(FILES_BUCKET).upload(path, bytes, { contentType: mime });
  if (error) throw error;
  const fd = new FormData();
  fd.set("file_path", path);
  fd.set("file_name", name);
  fd.set("file_size", String(bytes.length));
  fd.set("file_mime", mime);
  return { path, fd };
}

const save = (user: TestUser, fd: FormData) => runAsUser(user.email, () => saveResume(fd));
const screen = (user: TestUser) => runAsUser(user.email, () => getResumeScreen());
const removeAdvice = (user: TestUser, id: string) =>
  runAsUser(user.email, () => deleteRow("resume_advice" as Parameters<typeof deleteRow>[0], id));

/** Un CV ya subido y guardado con la acción. */
async function withResume(user: TestUser, options?: Parameters<typeof upload>[1]) {
  const { path, fd } = await upload(user, options);
  expect(await save(user, fd)).toBeUndefined();
  return path;
}

async function advise(user: TestUser, titulo: string, tipo = "mejora") {
  const result = await call(user, "guardar_consejo_curriculum", { tipo, titulo, texto: `## ${titulo}` });
  expect(result.error).toBeUndefined();
  return result.id as string;
}

const rows = async (user: TestUser) =>
  ((await user.db.from("resumes").select("file_path, file_name, content_md, uploaded_at")).data ?? []) as Array<{
    file_path: string;
    file_name: string;
    content_md: string | null;
    uploaded_at: string;
  }>;
const adviceRows = async (user: TestUser) => (await user.db.from("resume_advice").select("id, kind, title, body")).data ?? [];
const notices = async (user: TestUser) => (await user.db.from("notifications").select("kind, title, body, url")).data ?? [];

/** Rutas que quedan en una carpeta del usuario. */
const stored = async (user: TestUser, folder = "curriculum") =>
  ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/${folder}`)).data ?? []).map((f) => `${user.id}/${folder}/${f.name}`);

/** Cambia una fecha para no depender del reloj. */
async function backdate(user: TestUser, table: "resumes" | "resume_advice", column: string, value: string, id?: string) {
  const query = user.db.from(table).update({ [column]: value });
  const { error } = await (id ? query.eq("id", id) : query.eq("user_id", user.id));
  if (error) throw error;
}

describe("CV (CA-2)", () => {
  it("CA-2: guarda la fila con el texto del PDF y la pantalla lo enseña con un enlace para verlo, sin el texto", async () => {
    const user = await newUser();
    const path = await withResume(user);

    const [row, ...more] = await rows(user);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ file_path: path, file_name: "cv.pdf" });
    expect(row.content_md).toContain("--- Página 1 ---");
    expect(await stored(user)).toEqual([path]);

    const view = await screen(user);
    expect(view.userId).toBe(user.id);
    expect(view.resume).toEqual({ fileName: "cv.pdf", uploadedAt: expect.any(String), url: expect.any(String) });
    expect(JSON.stringify(view)).not.toContain("calcula el gradiente");
    expect((await fetch(view.resume!.url!)).ok).toBe(true);
  });

  it("CA-2: al cambiarlo queda una sola fila, con la fecha nueva, y el archivo anterior desaparece", async () => {
    const user = await newUser();
    await withResume(user);
    await backdate(user, "resumes", "uploaded_at", "2026-01-01T00:00:00Z");

    const second = await withResume(user, { name: "cv-nuevo.pdf" });
    const after = await rows(user);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ file_path: second, file_name: "cv-nuevo.pdf" });
    expect(Date.parse(after[0].uploaded_at)).toBeGreaterThan(Date.parse("2026-01-01T00:00:00Z"));
    expect(await stored(user)).toEqual([second]);
  });

  it("CA-2: al borrarlo desaparecen la fila y el archivo; las recomendaciones se quedan", async () => {
    const user = await newUser();
    await withResume(user);
    await advise(user, "Se queda");

    expect(await runAsUser(user.email, () => deleteResume())).toBeUndefined();
    expect(await rows(user)).toEqual([]);
    expect(await stored(user)).toEqual([]);
    expect(await adviceRows(user)).toHaveLength(1);
    const view = await screen(user);
    expect(view.resume).toBeNull();
    expect(view.advice).toMatchObject([{ title: "Se queda", old: true }]);
  });

  it("CA-2: otro tipo de archivo o un PDF que no se abre se rechazan, se borra lo subido y el CV anterior sigue", async () => {
    const user = await newUser();
    const current = await withResume(user);
    const text = Buffer.from("esto no es un PDF");

    const plain = await upload(user, { bytes: text, name: "cv.txt", mime: "text/plain" });
    expect(await save(user, plain.fd)).toEqual({ error: NOT_PDF });
    const broken = await upload(user, { bytes: text });
    expect(await save(user, broken.fd)).toEqual({ error: UNREADABLE_PDF });

    expect(await stored(user)).toEqual([current]);
    expect((await rows(user)).map((r) => r.file_path)).toEqual([current]);
  });

  it("CA-2: no acepta ni borra un archivo de fuera de la carpeta curriculum", async () => {
    const user = await newUser();
    const other = await upload(user, { folder: "subjects" });

    expect(await save(user, other.fd)).toEqual({ error: "Elige un archivo" });
    expect(await rows(user)).toEqual([]);
    expect(await stored(user, "subjects")).toEqual([other.path]);
  });
});

describe("RLS (CA-3)", () => {
  it("CA-3: B no ve, no lee ni borra el CV ni las recomendaciones de A", async () => {
    const a = await newUser();
    const b = await newUser();
    const path = await withResume(a);
    const advice = await advise(a, "De A");

    expect(await call(b, "ver_curriculum")).toEqual({ error: NO_RESUME });
    expect(await call(b, "ver_pagina_curriculum", { pagina: 1 })).toEqual({ error: NO_RESUME });
    expect(await screen(b)).toEqual({ userId: b.id, resume: null, advice: [] });
    expect((await b.db.storage.from(FILES_BUCKET).download(path)).error).not.toBeNull();

    const forged = new FormData();
    forged.set("file_path", path);
    forged.set("file_name", "cv.pdf");
    forged.set("file_mime", "application/pdf");
    expect(await save(b, forged)).toEqual({ error: "Elige un archivo" });
    await removeAdvice(b, advice);
    await runAsUser(b.email, () => deleteResume());

    expect(await stored(a)).toEqual([path]);
    expect(await rows(a)).toHaveLength(1);
    expect(await adviceRows(a)).toHaveLength(1);
  });
});

describe("MCP", () => {
  it("CA-5: ver_curriculum da el texto, la formación, los proyectos sin clientes ni dinero y las recomendaciones", async () => {
    const user = await newUser();
    await withResume(user);
    const { data: client, error: e1 } = await user.db.from("clients").insert({ name: "Cliente Reservado" }).select("id").single();
    if (e1) throw e1;
    const { error: e2 } = await user.db
      .from("projects")
      .insert({ name: "Tienda online", client_id: client.id, budget: 98765, tech: ["Next.js", "Stripe"], status: "en_curso" });
    if (e2) throw e2;
    const { error: e3 } = await user.db
      .from("education")
      .insert({ kind: "titulacion", level: "grado", title: "Grado en Informática", center: "USC", start_year: 2022, hours: 240, grade: "8,1" });
    if (e3) throw e3;
    await advise(user, "Ordena la experiencia");

    const result = await call(user, "ver_curriculum");
    expect(Object.keys(result).sort()).toEqual(["archivo", "aviso", "formacion", "proyectos", "recomendaciones_anteriores", "subido", "texto"]);
    expect(result.archivo).toBe("cv.pdf");
    expect(Date.parse(result.subido as string)).toBe(Date.parse((await rows(user))[0].uploaded_at));
    expect(result.texto).toContain("--- Página 1 ---");
    expect(result.aviso).toBeNull();

    const [education] = result.formacion as Out[];
    expect(Object.keys(education).sort()).toEqual(["centro", "desde", "hasta", "horas", "nivel", "nota", "tipo", "titulo"]);
    expect(education).toMatchObject({ titulo: "Grado en Informática", centro: "USC", desde: 2022, hasta: null, horas: 240, nota: "8,1" });

    const [project] = result.proyectos as Out[];
    expect(Object.keys(project)).toEqual(["nombre", "tecnologias", "estado"]);
    expect(project).toMatchObject({ nombre: "Tienda online", tecnologias: ["Next.js", "Stripe"] });
    expect(JSON.stringify(result)).not.toContain("Cliente Reservado");
    expect(JSON.stringify(result)).not.toContain("98765");

    expect(result.recomendaciones_anteriores).toMatchObject([{ titulo: "Ordena la experiencia" }]);
    expect(Object.keys((result.recomendaciones_anteriores as Out[])[0]).sort()).toEqual(["fecha", "tipo", "titulo"]);
  });

  it("CA-5: si no había texto guardado lo lee y lo guarda; si es muy largo, lo corta y avisa", async () => {
    const user = await newUser();
    await withResume(user);
    const setText = async (content_md: string | null) => {
      const { error } = await user.db.from("resumes").update({ content_md }).eq("user_id", user.id);
      if (error) throw error;
    };

    await setText(null);
    expect((await call(user, "ver_curriculum")).texto).toContain("--- Página 1 ---");
    expect((await rows(user))[0].content_md).toContain("--- Página 1 ---");

    await setText("a".repeat(46_000));
    const long = await call(user, "ver_curriculum");
    expect(long.texto).toBe("a".repeat(45_000));
    expect(long.aviso).toBe("El texto está recortado: mira el resto con ver_pagina_curriculum.");
  });

  it("CA-5: un PDF sin texto se guarda y manda a mirar sus páginas", async () => {
    const user = await newUser();
    await withResume(user, { bytes: blankPdf() });

    expect((await rows(user))[0].content_md).toBeNull();
    expect(await call(user, "ver_curriculum")).toMatchObject({
      texto: null,
      aviso: "El PDF no tiene texto (escaneado o hecho con imágenes): míralo con ver_pagina_curriculum (pagina 1, 2…).",
    });
  });

  it("CA-5 y CA-6: sin CV, las dos herramientas de lectura dicen que no hay", async () => {
    const user = await newUser();
    expect(await call(user, "ver_curriculum")).toEqual({ error: NO_RESUME });
    expect(await call(user, "ver_pagina_curriculum", { pagina: 1 })).toEqual({ error: NO_RESUME });
  });

  it("CA-6: ver_pagina_curriculum devuelve la página como PNG y falla fuera de rango", async () => {
    const user = await newUser();
    await withResume(user);

    const result = await call(user, "ver_pagina_curriculum", { pagina: 1 });
    expect(result.text).toBe("«cv.pdf» · página 1 de 1.");
    const image = result.imagen as { data: string; mimeType: string };
    expect(image.mimeType).toBe("image/png");
    expect(Buffer.from(image.data, "base64").subarray(1, 4).toString()).toBe("PNG");

    expect(await call(user, "ver_pagina_curriculum", { pagina: 999 })).toEqual({ error: "El currículum tiene 1 página" });
  });

  it("CA-7 y CA-22 (spec 016): guardar_consejo_curriculum guarda y avisa al móvil con enlace a /empleo/curriculum", async () => {
    const user = await newUser();
    await withResume(user);

    const result = await call(user, "guardar_consejo_curriculum", { tipo: "oferta", titulo: "  Backend en Acme  ", texto: "## Destaca SQL" });
    expect(result).toEqual({ id: expect.any(String), mensaje: "Recomendación guardada y avisado al móvil." });
    expect(await adviceRows(user)).toEqual([{ id: result.id, kind: "oferta", title: "Backend en Acme", body: "## Destaca SQL" }]);
    expect(await notices(user)).toEqual([
      {
        kind: "claude",
        title: "Claude te ha dejado una recomendación para tu CV",
        body: "«Backend en Acme» · Adaptar a una oferta",
        url: "/empleo/curriculum",
      },
    ]);
  });

  it("CA-7: sin CV no guarda ni avisa", async () => {
    const user = await newUser();
    expect(await call(user, "guardar_consejo_curriculum", { tipo: "mejora", titulo: "T", texto: "x" })).toEqual({ error: NO_RESUME });
    expect(await adviceRows(user)).toEqual([]);
    expect(await notices(user)).toEqual([]);
  });
});

describe("pantalla (CA-8)", () => {
  it("CA-8: lista de la más nueva a la más antigua, marca las de un CV anterior y deja borrarlas", async () => {
    const user = await newUser();
    await withResume(user);
    await backdate(user, "resumes", "uploaded_at", "2026-01-01T00:00:00Z");
    const first = await advise(user, "Primera");
    const second = await advise(user, "Segunda", "aprender");
    await backdate(user, "resume_advice", "created_at", "2026-02-01T00:00:00Z", first);
    // Posterior a cualquier CV que se suba durante el test.
    await backdate(user, "resume_advice", "created_at", "2099-01-01T00:00:00Z", second);

    const before = await screen(user);
    expect(before.advice.map((a) => [a.id, a.old])).toEqual([
      [second, false],
      [first, false],
    ]);
    expect(before.advice[0]).toEqual({
      id: second,
      kind: "aprender",
      title: "Segunda",
      body: "## Segunda",
      createdAt: expect.any(String),
      old: false,
    });

    await withResume(user);
    expect((await screen(user)).advice.map((a) => [a.id, a.old])).toEqual([
      [second, false],
      [first, true],
    ]);

    expect(await removeAdvice(user, first)).toBeUndefined();
    expect((await screen(user)).advice.map((a) => a.id)).toEqual([second]);
  });
});
