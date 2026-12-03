// Servidor MCP: secretos, lista de herramientas, separación de cuentas y avisos (CA-47 a CA-51).
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, todayISO } from "@/lib/dates";
import { mcpClient } from "../support/mcp";
import { adminClient, signedIn } from "../support/users";

// web-push simulado: nunca sale nada hacia un servicio de push real.
const push = vi.hoisted(() => ({ sendNotification: vi.fn<(sub: { endpoint: string }, payload?: string) => Promise<{ statusCode: number }>>(async () => ({ statusCode: 201 })), setVapidDetails: vi.fn() }));
vi.mock("web-push", () => push);

type Route = typeof import("@/app/api/mcp/[secret]/route");
let POST: Route["POST"];
let MCP_TOOLS: (typeof import("@/features/mcp/tools"))["MCP_TOOLS"];

const env = process.env;
const owner = { email: env.ROOT_EMAIL!, password: env.ROOT_PASSWORD! };
const pareja = { email: env.PAREJA_EMAIL!, password: env.PAREJA_PASSWORD!, secret: env.PAREJA_MCP_SECRET! };
const tag = randomUUID().slice(0, 8);
const endpoint = `https://push.test/dueno-${tag}`;
let ownerDb: Awaited<ReturnType<typeof signedIn>>;
let parejaDb: Awaited<ReturnType<typeof signedIn>>;

beforeAll(async () => {
  // Claves VAPID falsas después de la guardia: push.ts las lee al importarse.
  env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "clave-publica-falsa";
  env.VAPID_PRIVATE_KEY = "clave-privada-falsa";
  ({ POST } = await import("@/app/api/mcp/[secret]/route"));
  ({ MCP_TOOLS } = await import("@/features/mcp/tools"));

  [ownerDb, parejaDb] = await Promise.all([signedIn(owner.email, owner.password), signedIn(pareja.email, pareja.password)]);
  const ownerId = (await ownerDb.auth.getUser()).data.user!.id;
  const admin = adminClient();
  await admin.from("settings").upsert({ user_id: ownerId, notifications: { silencio: false } }, { onConflict: "user_id" });
  await ownerDb.from("push_subscriptions").insert({ endpoint, p256dh: "p", auth: "a" });
  await ownerDb.from("subjects").insert({ name: `Solo de A ${tag}` });
  await parejaDb.from("subjects").insert({ name: `Solo de B ${tag}` });
});

afterAll(async () => {
  await ownerDb.from("push_subscriptions").delete().eq("endpoint", endpoint);
  await ownerDb.from("subjects").delete().like("name", `%${tag}`);
  await parejaDb.from("subjects").delete().like("name", `%${tag}`);
  await ownerDb.from("notifications").delete().like("title", `%${tag}%`);
  env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "";
  env.VAPID_PRIVATE_KEY = "";
});

beforeEach(() => push.sendNotification.mockClear());

describe("secretos (CA-47)", () => {
  it.each(["inventado", "cd".repeat(24), ""])("responde 404 con %j", async (secret) => {
    const { status } = await mcpClient(POST, secret).initialize();
    expect(status).toBe(404);
  });
});

describe("herramientas (CA-48, CA-49)", () => {
  it("el dueño ve exactamente MCP_TOOLS", async () => {
    const client = mcpClient(POST, env.MCP_SECRET!);
    expect((await client.initialize()).status).toBe(200);
    expect((await client.listTools()).sort()).toEqual(MCP_TOOLS.map((t) => t.name).sort());
  });

  it("cada conector solo ve los datos de su cuenta", async () => {
    const asPareja = await mcpClient(POST, pareja.secret).call("estudios");
    expect(asPareja.isError).toBe(false);
    expect(asPareja.text).toContain(`Solo de B ${tag}`);
    expect(asPareja.text).not.toContain(`Solo de A ${tag}`);

    const asOwner = await mcpClient(POST, env.MCP_SECRET!).call("estudios");
    expect(asOwner.text).toContain(`Solo de A ${tag}`);
    expect(asOwner.text).not.toContain(`Solo de B ${tag}`);
  });
});

describe("asignatura", () => {
  it("incluye los archivos de General (guía docente), con su id para leer_archivo", async () => {
    const subject = (await ownerDb.from("subjects").insert({ name: `Con guía ${tag}` }).select("id").single()).data!;
    const topic = (await ownerDb.from("topics").insert({ subject_id: subject.id, title: "Tema 1" }).select("id").single()).data!;
    const guia = (
      await ownerDb.from("study_files").insert({ subject_id: subject.id, name: `Guía docente ${tag}.pdf`, kind: "general", storage_path: `x/${tag}-guia.pdf` }).select("id").single()
    ).data!;
    await ownerDb.from("study_files").insert({ subject_id: subject.id, topic_id: topic.id, name: `Boletín ${tag}.pdf`, kind: "boletin", storage_path: `x/${tag}-bol.pdf` });

    const result = await mcpClient(POST, env.MCP_SECRET!).call("asignatura", { subject_id: subject.id });
    expect(result.isError).toBe(false);
    const data = JSON.parse(result.text) as { general: Array<{ id: string; nombre: string }>; temas: Array<{ archivos: Array<{ nombre: string }> }> };
    expect(data.general).toEqual([expect.objectContaining({ id: guia.id, nombre: `Guía docente ${tag}.pdf` })]);
    expect(data.temas[0].archivos.map((f) => f.nombre)).toEqual([`Boletín ${tag}.pdf`]);
  });
});

describe("enviar_aviso (CA-50, CA-51)", () => {
  const parejaCount = async () => (await parejaDb.from("notifications").select("id", { count: "exact", head: true })).count;

  it("guarda el aviso y lo manda una vez por push", async () => {
    const before = await parejaCount();
    const titulo = `Prueba ${tag}`;
    const result = await mcpClient(POST, env.MCP_SECRET!).call("enviar_aviso", { titulo });
    expect(result).toMatchObject({ isError: false });
    expect(result.text).toContain("Aviso enviado.");

    const { data } = await ownerDb.from("notifications").select("kind, title, sent_at").eq("title", titulo);
    expect(data).toEqual([{ kind: "claude", title: titulo, sent_at: expect.any(String) }]);
    expect(push.sendNotification).toHaveBeenCalledTimes(1);
    expect(push.sendNotification.mock.calls[0]).toEqual([expect.objectContaining({ endpoint }), expect.any(String)]);
    expect(await parejaCount()).toBe(before);
  });

  it("rechaza un título vacío y programa sin mandar si lleva cuando", async () => {
    const client = mcpClient(POST, env.MCP_SECRET!);
    const empty = await client.call("enviar_aviso", { titulo: "" });
    expect(empty.isError).toBe(true);

    const cuando = new Date(Date.now() + 86_400_000).toISOString();
    const titulo = `Programado ${tag}`;
    const scheduled = await client.call("enviar_aviso", { titulo, cuando });
    expect(scheduled.text).toContain("Aviso programado.");
    const { data } = await ownerDb.from("notifications").select("send_at, sent_at").eq("title", titulo).single();
    expect(new Date(data!.send_at).toISOString()).toBe(cuando);
    expect(data!.sent_at).toBeNull();
    expect(push.sendNotification).not.toHaveBeenCalled();
  });
});

describe("dominio automático y temas del examen (spec 010)", () => {
  type TopicOut = { id: string; dominio: number; dominio_calculado: number; dominio_automatico: boolean };
  type ExamOut = { id?: string; tipo: string; temas: Array<{ id: string; titulo: string }>; todos_los_temas: boolean };

  const insert = async (table: string, fields: Record<string, unknown>) => {
    const { data, error } = await ownerDb.from(table).insert(fields).select("id").single();
    if (error) throw new Error(`No se pudo crear ${table}: ${error.message}`);
    return data as { id: string };
  };
  const day = (offset: number) => addDays(todayISO(), offset);

  it("CA-7: asignatura trae dominio, dominio_calculado y dominio_automatico; con mastery null vuelve a automático", async () => {
    const client = mcpClient(POST, env.MCP_SECRET!);
    const subject = await insert("subjects", { name: `Dominio ${tag}` });
    const topic = await insert("topics", { subject_id: subject.id, title: "Tema" });
    for (let i = 0; i < 5; i++) await insert("topic_contents", { topic_id: topic.id, title: `C${i}`, done: i < 3, position: i }); // calculado 3

    const read = async () => {
      const result = await client.call("asignatura", { subject_id: subject.id });
      expect(result.isError).toBe(false);
      return (JSON.parse(result.text) as { temas: TopicOut[] }).temas.find((t) => t.id === topic.id);
    };

    expect(await read()).toMatchObject({ dominio: 3, dominio_calculado: 3, dominio_automatico: true });

    expect((await client.call("actualizar_dominio_tema", { topic_id: topic.id, mastery: 4 })).isError).toBe(false);
    expect(await read()).toMatchObject({ dominio: 4, dominio_calculado: 3, dominio_automatico: false });

    const reset = await client.call("actualizar_dominio_tema", { topic_id: topic.id, mastery: null });
    expect(reset.isError, reset.text).toBe(false);
    expect(await read()).toMatchObject({ dominio: 3, dominio_calculado: 3, dominio_automatico: true });
  });

  it("CA-18: crear_examen guarda los temas, y estudios y asignatura devuelven temas y todos_los_temas", async () => {
    const client = mcpClient(POST, env.MCP_SECRET!);
    const subject = await insert("subjects", { name: `Examen ${tag}` });
    const [a, b] = [await insert("topics", { subject_id: subject.id, title: "Tema A", position: 0 }), await insert("topics", { subject_id: subject.id, title: "Tema B", position: 1 })];
    await insert("topics", { subject_id: subject.id, title: "Tema C", position: 2 });

    const parcial = await client.call("crear_examen", { subject_id: subject.id, exam_date: day(10), kind: "parcial", temas: [a.id, b.id] });
    expect(parcial.isError, parcial.text).toBe(false);
    const final = await client.call("crear_examen", { subject_id: subject.id, exam_date: day(30), kind: "final" });
    expect(final.isError, final.text).toBe(false);

    const { data: rows } = await ownerDb.from("exams").select("*").eq("subject_id", subject.id);
    const byKind = new Map((rows ?? []).map((r) => [r.kind as string, r as { id: string; topic_ids: string[] }]));
    expect([...(byKind.get("parcial")?.topic_ids ?? [])].sort()).toEqual([a.id, b.id].sort());
    expect(byKind.get("final")?.topic_ids).toEqual([]);

    const titles = (e: ExamOut | undefined) => e?.temas.map((t) => ({ id: t.id, titulo: t.titulo }));
    const expectedTemas = [
      { id: a.id, titulo: "Tema A" },
      { id: b.id, titulo: "Tema B" },
    ];

    const estudios = JSON.parse((await client.call("estudios")).text) as { examenes: ExamOut[] };
    const inEstudios = (kind: string) => estudios.examenes.find((e) => e.id === byKind.get(kind)?.id);
    expect(titles(inEstudios("parcial"))).toEqual(expectedTemas);
    expect(inEstudios("parcial")?.todos_los_temas).toBe(false);
    expect(inEstudios("final")?.todos_los_temas).toBe(true);

    const asignatura = JSON.parse((await client.call("asignatura", { subject_id: subject.id })).text) as { examenes: ExamOut[] };
    const inAsignatura = (kind: string) => asignatura.examenes.find((e) => e.tipo === kind);
    expect(titles(inAsignatura("parcial"))).toEqual(expectedTemas);
    expect(inAsignatura("parcial")?.todos_los_temas).toBe(false);
    expect(inAsignatura("final")?.todos_los_temas).toBe(true);
  });

  it("CA-10: crear_examen con un tema de otra asignatura da el error y no guarda el examen", async () => {
    const client = mcpClient(POST, env.MCP_SECRET!);
    const subject = await insert("subjects", { name: `Sin ajenos ${tag}` });
    const other = await insert("subjects", { name: `Ajena ${tag}` });
    const foreign = await insert("topics", { subject_id: other.id, title: "De otra" });

    const result = await client.call("crear_examen", { subject_id: subject.id, exam_date: day(10), kind: "parcial", temas: [foreign.id] });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/El tema .+ no es de esta asignatura/);
    expect((await ownerDb.from("exams").select("id").eq("subject_id", subject.id)).data).toEqual([]);
  });
});
