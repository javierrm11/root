// Publicar en LinkedIn desde root (spec 023): programar, el programador, que nunca salga dos veces, los fallos, la
// edición de Claude, las cuentas separadas y la conexión. LinkedIn se simula: ningún test publica de verdad.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { disconnectLinkedin, publishNow, schedulePost, schedulePosts, unschedulePost } from "@/features/contenido/linkedin-actions";
import { completeConnection, stateCookie } from "@/features/contenido/linkedin-connect";
import { expiryNotice, getLinkedinAccount, publishDue } from "@/features/contenido/linkedin-publish";
import { TOO_LATE, UNKNOWN_RESULT } from "@/features/contenido/linkedin-publish-logic";
import { encryptToken } from "@/features/contenido/linkedin-token";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { addDays, todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { adminClient, createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

const SECRET = "secreto-de-la-app-de-linkedin";
const env = process.env;
const realFetch = globalThis.fetch;
let GET: (typeof import("@/app/api/cron/linkedin/route"))["GET"];
let a: TestUser;
let b: TestUser;

/** Las publicaciones que se han pedido a LinkedIn (autor, texto y si llevaban imagen). */
let shares: Array<{ author: string; text: string; category: string }> = [];
/** Qué contesta ugcPosts: un estado HTTP, o "corte" para que la llamada no responda. */
let reply: number | "corte" = 201;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });

beforeAll(async () => {
  env.LINKEDIN_CLIENT_ID = "app-de-prueba";
  env.LINKEDIN_CLIENT_SECRET = SECRET;
  // Solo se simula LinkedIn: Supabase sigue usando el fetch de verdad.
  vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!/^https:\/\/(www|api)\.linkedin\.com\//.test(url)) return realFetch(input, init);
    if (url.includes("/accessToken")) return json({ access_token: "token-nuevo", expires_in: 5_184_000 });
    if (url.includes("/userinfo")) return json({ sub: "abc123", name: "Persona de Prueba" });
    if (url.includes("registerUpload")) {
      return json({ value: { asset: "urn:li:digitalmediaAsset:1", uploadMechanism: { "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest": { uploadUrl: "https://api.linkedin.com/mediaUpload/1" } } } });
    }
    if (url.includes("/mediaUpload/")) return new Response(null, { status: 201 });
    const body = JSON.parse(String(init?.body));
    const share = body.specificContent["com.linkedin.ugc.ShareContent"];
    shares.push({ author: body.author, text: share.shareCommentary.text, category: share.shareMediaCategory });
    if (reply === "corte") throw new Error("corte de red");
    return json({}, reply, { "x-restli-id": `urn:li:share:${shares.length}` });
  });
  ({ GET } = await import("@/app/api/cron/linkedin/route"));
  [a, b] = await Promise.all([createTestUser("li-a"), createTestUser("li-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});

beforeEach(async () => {
  shares = [];
  reply = 201;
  await Promise.all([a, b].map((u) => u.db.from("linkedin_posts").delete().eq("user_id", u.id)));
  await Promise.all([connect(a, 30), connect(b, 30)]);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  env.LINKEDIN_CLIENT_ID = "";
  env.LINKEDIN_CLIENT_SECRET = "";
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

async function connect(user: TestUser, days: number) {
  const { error } = await user.db
    .from("linkedin_accounts")
    .upsert(
      { user_id: user.id, name: "Persona", member_urn: `urn:li:person:${user.id}`, token: encryptToken("token", SECRET, user.id), expires_at: inDays(days) },
      { onConflict: "user_id" },
    );
  if (error) throw error;
}

type Row = { id: string; scheduled_at: string | null; claimed_at: string | null; published_at: string | null; publish_error: string | null; linkedin_urn: string | null };

async function seedPost(user: TestUser, fields: Record<string, unknown> = {}) {
  const { data, error } = await user.db
    .from("linkedin_posts")
    .insert({ title: "Post", body: "Uno\n\nDos", publish_date: addDays(todayISO(), 5), publish_time: "09:00", ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data as Row;
}
const row = async (user: TestUser, id: string) => (await user.db.from("linkedin_posts").select("*").eq("id", id).maybeSingle()).data as Row;
const due = () => ({ scheduled_at: new Date(Date.now() - 60_000).toISOString() });
const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);
const notices = async (user: TestUser) =>
  ((await user.db.from("notifications").select("title")).data ?? []).map((n) => n.title as string);

describe("programar (CA-4, CA-5)", () => {
  it("programa y quita la programación", async () => {
    const post = await seedPost(a);
    expect(await as(a, () => schedulePost(post.id))).toBeUndefined();
    expect((await row(a, post.id)).scheduled_at).not.toBeNull();
    await as(a, () => unschedulePost(post.id));
    expect((await row(a, post.id)).scheduled_at).toBeNull();
  });

  it("«Programar todas» programa los que se le pasan, cada uno a su hora, y nada de otro usuario", async () => {
    const first = await seedPost(a);
    const second = await seedPost(a, { publish_date: addDays(todayISO(), 6) });
    const unseen = await seedPost(a);
    const failed = await seedPost(a, { publish_error: UNKNOWN_RESULT });
    const foreign = await seedPost(b);
    expect(await as(a, () => schedulePosts([first.id, second.id, failed.id, foreign.id]))).toBeUndefined();
    const at = async (user: TestUser, id: string) => (await row(user, id)).scheduled_at;
    expect(new Date((await at(a, second.id))!).getTime()).toBeGreaterThan(new Date((await at(a, first.id))!).getTime());
    expect([await at(a, unseen.id), await at(a, failed.id), await at(b, foreign.id)]).toEqual([null, null, null]);
  });

  it("no programa si el permiso caduca antes, ha caducado o no hay conexión", async () => {
    const post = await seedPost(a);
    await connect(a, 1);
    expect(await as(a, () => schedulePost(post.id))).toEqual({ error: "Vuelve a conectar LinkedIn: el permiso caduca antes de ese día" });
    await connect(a, -1);
    expect(await as(a, () => schedulePost(post.id))).toHaveProperty("error");
    await as(a, () => disconnectLinkedin());
    expect(await as(a, () => schedulePost(post.id))).toEqual({ error: "Conecta LinkedIn en Ajustes" });
    expect((await row(a, post.id)).scheduled_at).toBeNull();
  });
});

describe("programador (CA-6 a CA-9)", () => {
  it("publica con la imagen y el texto exacto, lo apunta y avisa", async () => {
    const path = `${a.id}/linkedin/imagen.png`;
    await a.db.storage.from(FILES_BUCKET).upload(path, Buffer.from("png"), { contentType: "image/png", upsert: true });
    const post = await seedPost(a, { ...due(), image_path: path, image_alt: "Un dibujo" });
    expect(await as(a, () => publishDue())).toEqual({ publicados: 1, fallidos: 0 });
    expect(shares).toEqual([{ author: `urn:li:person:${a.id}`, text: "Uno\n\nDos", category: "IMAGE" }]);
    expect(await row(a, post.id)).toMatchObject({ linkedin_urn: "urn:li:share:1", scheduled_at: null, claimed_at: null, publish_error: null });
    expect((await row(a, post.id)).published_at).not.toBeNull();
    expect(await notices(a)).toContain("Publicado en LinkedIn");
  });

  it("dos pasadas a la vez publican una sola vez", async () => {
    await seedPost(a, due());
    await Promise.all([as(a, () => publishDue()), as(a, () => publishDue())]);
    expect(shares).toHaveLength(1);
  });

  it.each([
    [422, "LinkedIn lo ha rechazado (error 422 de LinkedIn)"],
    [503, UNKNOWN_RESULT],
    ["corte", UNKNOWN_RESULT],
  ] as const)("con %s queda como fallido y no se reintenta", async (answer, reason) => {
    reply = answer;
    const post = await seedPost(a, due());
    await as(a, () => publishDue());
    await as(a, () => publishDue());
    expect(shares).toHaveLength(1);
    expect(await row(a, post.id)).toMatchObject({ published_at: null, scheduled_at: null, claimed_at: null, publish_error: reason });
  });

  it("no publica con más de 6 horas de retraso ni antes de hora", async () => {
    const late = await seedPost(a, { scheduled_at: new Date(Date.now() - 7 * 3_600_000).toISOString() });
    const future = await seedPost(a, { scheduled_at: inDays(2) });
    await as(a, () => publishDue());
    expect(shares).toEqual([]);
    expect(await row(a, late.id)).toMatchObject({ scheduled_at: null, publish_error: TOO_LATE });
    expect((await row(a, future.id)).scheduled_at).not.toBeNull();
  });
});

describe("Claude edita un programado (CA-10)", () => {
  it("le quita la programación y lo avisa", async () => {
    const post = await seedPost(a, { scheduled_at: inDays(5) });
    const tool = MCP_TOOLS.find((t) => t.name === "guardar_post_linkedin")!;
    const out = await as(a, async () =>
      tool.run(tool.input.parse({ id: post.id, titulo: "Post", texto: "Otro texto", dia: addDays(todayISO(), 5), hora: "09:00" })),
    );
    expect(out).toMatchObject({ aviso: expect.stringContaining("ya no lo está") });
    expect((await row(a, post.id)).scheduled_at).toBeNull();
  });
});

describe("cuentas separadas (CA-11)", () => {
  it("B no programa ni publica un post de A, ni ve su conexión", async () => {
    const post = await seedPost(a);
    expect(await as(b, () => schedulePost(post.id))).toEqual({ error: "Post no encontrado" });
    expect(await as(b, () => publishNow(post.id))).toHaveProperty("error");
    expect(shares).toEqual([]);
    expect((await b.db.from("linkedin_accounts").select("user_id")).data).toEqual([{ user_id: b.id }]);
  });

  it("el programador publica cada post con su cuenta", async () => {
    await seedPost(a, due());
    await seedPost(b, due());
    const response = await GET(new Request("http://localhost:3000/api/cron/linkedin", { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }));
    expect(response.status).toBe(200);
    expect(shares.map((s) => s.author).sort()).toEqual([`urn:li:person:${a.id}`, `urn:li:person:${b.id}`].sort());
  });
});

describe("programador sin autorización (CA-12)", () => {
  it.each([undefined, "Bearer otro"])("responde 401 con %j", async (authorization) => {
    await seedPost(a, due());
    const response = await GET(new Request("http://localhost:3000/api/cron/linkedin", { headers: authorization ? { authorization } : {} }));
    expect(response.status).toBe(401);
    expect(shares).toEqual([]);
  });
});

describe("conexión (CA-13)", () => {
  const input = (user: TestUser, fields: Partial<Parameters<typeof completeConnection>[0]> = {}) => ({
    code: "codigo",
    error: null,
    state: "s1",
    cookie: stateCookie("s1", user.id),
    redirectUri: "http://localhost:3000/api/linkedin/callback",
    ...fields,
  });

  it("guarda el permiso cifrado", async () => {
    expect(await as(a, () => completeConnection(input(a)))).toBe("conectado");
    const { data } = await adminClient().from("linkedin_accounts").select("name, member_urn, token").eq("user_id", a.id).single();
    expect(data).toMatchObject({ name: "Persona de Prueba", member_urn: "urn:li:person:abc123" });
    expect(data!.token).not.toContain("token-nuevo");
  });

  it("no guarda nada con otro state, otra sesión o permiso denegado", async () => {
    await as(a, () => disconnectLinkedin());
    expect(await as(a, () => completeConnection(input(a, { cookie: stateCookie("otro", a.id) })))).toBe("caducado");
    expect(await as(a, () => completeConnection(input(a, { cookie: stateCookie("s1", b.id) })))).toBe("caducado");
    expect(await as(a, () => completeConnection(input(a, { cookie: undefined })))).toBe("caducado");
    expect(await as(a, () => completeConnection(input(a, { code: null, error: "user_cancelled_authorize" })))).toBe("denegado");
    expect(await as(a, () => getLinkedinAccount())).toBeNull();
  });
});

describe("aviso de caducidad (CA-14)", () => {
  it.each([
    [7, "Tu permiso de LinkedIn caduca en 7 días"],
    [1, "Mañana caduca tu permiso de LinkedIn"],
    [20, null],
  ])("a %i días", async (days, title) => {
    await connect(a, days);
    const notice = await as(a, () => expiryNotice(todayISO()));
    expect(notice?.title ?? null).toBe(title);
  });
});
