// Servidor MCP: secretos, lista de herramientas, separación de cuentas y avisos (CA-47 a CA-51).
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
