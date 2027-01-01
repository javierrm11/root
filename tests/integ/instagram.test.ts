// Publicaciones de Instagram (spec 026): guardar y editar por MCP, programar, publicar sin repetir, cuentas separadas,
// y conexión. Instagram se simula: ningún test publica de verdad.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getCalendarItems } from "@/features/calendario/queries";
import { deleteInstagramPost, scheduleInstagramPost } from "@/features/contenido/instagram-actions";
import { completeInstagramConnection } from "@/features/contenido/instagram-connect";
import { publishDue } from "@/features/contenido/instagram-publish";
import { stateCookie } from "@/features/contenido/linkedin-connect";
import { UNKNOWN_RESULT } from "@/features/contenido/linkedin-publish-logic";
import { encryptToken } from "@/features/contenido/linkedin-token";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { addDays, todayISO } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

const SECRET = "secreto-de-la-app-de-instagram";
const env = process.env;
const realFetch = globalThis.fetch;
const DAY = addDays(todayISO(), 5);
let a: TestUser;
let b: TestUser;
/** Los contenedores y las publicaciones que se han pedido a Instagram. */
let containers: Array<Record<string, unknown>> = [];
let published: string[] = [];
let reply: number | "corte" = 200;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);

beforeAll(async () => {
  env.INSTAGRAM_APP_ID = "app-de-prueba";
  env.INSTAGRAM_APP_SECRET = SECRET;
  env.INSTAGRAM_CONFIG_ID = "config-de-prueba";
  // Solo se simula Instagram: Supabase sigue usando el fetch de verdad.
  vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!/^https:\/\/graph\.facebook\.com\//.test(url)) return realFetch(input, init);
    if (url.includes("access_token")) return json({ access_token: "token-nuevo" });
    if (url.includes("/me/assigned_instagram_accounts")) return json({ data: [{ id: "123", username: "cuenta.de.prueba" }] });
    if (url.includes("status_code")) return json({ status_code: "FINISHED" });
    if (url.includes("permalink")) return json({ permalink: "https://www.instagram.com/p/abc/" });
    if (url.endsWith("/media_publish")) {
      published.push(url);
      if (reply === "corte") throw new Error("corte de red");
      return json(reply === 200 ? { id: "m1" } : { error: { message: "No vale" } }, reply);
    }
    containers.push(JSON.parse(String(init?.body)));
    return json({ id: `c${containers.length}` });
  });
  [a, b] = await Promise.all([createTestUser("ig-a"), createTestUser("ig-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});

beforeEach(async () => {
  containers = [];
  published = [];
  reply = 200;
  await Promise.all([a, b].map((u) => u.db.from("instagram_posts").delete().eq("user_id", u.id)));
  await connect(a, 60);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  env.INSTAGRAM_APP_ID = "";
  env.INSTAGRAM_APP_SECRET = "";
  env.INSTAGRAM_CONFIG_ID = "";
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

async function connect(user: TestUser, days: number) {
  const token = encryptToken("token", SECRET, user.id, "instagram-token");
  const { error } = await user.db
    .from("instagram_accounts")
    .upsert({ user_id: user.id, name: "cuenta", ig_user_id: "123", token, expires_at: inDays(days) }, { onConflict: "user_id" });
  if (error) throw error;
}

const slide = (titular: string) => ({ imagen: { tipo: "portada", titular, foto: "taller" }, descripcion: titular });
const notice = { imagen: { tipo: "aviso", titular: "Dos", foto: "taller", aviso: { titulo: "Nueva cita", lineas: ["Jueves a las 10:00"] } }, descripcion: "Dos" };
const closing = { imagen: { tipo: "cierre" }, descripcion: "Cierre" };
const POST = { titulo: "Citas", servicio: "citas", texto: "Hola\n\n#pymes", diapositivas: [slide("Uno"), notice, closing], dia: DAY, hora: "19:00" };
const save = (user: TestUser, args: Record<string, unknown>) => {
  const tool = MCP_TOOLS.find((t) => t.name === "guardar_post_instagram")!;
  return as(user, async () => tool.run(tool.input.parse(args))) as Promise<{ id: string; error?: string; aviso?: string }>;
};
const row = async (user: TestUser, id: string) => (await user.db.from("instagram_posts").select("*").eq("id", id).maybeSingle()).data;
const files = async (user: TestUser) => ((await user.db.storage.from(FILES_BUCKET).list(`${user.id}/instagram`)).data ?? []).length;
const makeDue = (id: string) => a.db.from("instagram_posts").update({ scheduled_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", id);

describe("guardar y borrar (CA-1)", () => {
  it("guarda el carrusel, sale en el calendario, sustituye las imágenes al editar y lo borra entero", async () => {
    const { id } = await save(a, POST);
    const saved = await row(a, id);
    expect(saved).toMatchObject({ title: "Citas", service: "citas", image_alts: ["Uno", "Dos", "Cierre"], published_at: null });
    expect(await files(a)).toBe(3);
    // Spec 029: el diseño lo pone root, va en el nombre del archivo y el siguiente post lleva otro.
    const design = (r: { image_paths: string[] }) => r.image_paths[0].split("/").at(-1)!.split("-")[0];
    const next = await save(a, { ...POST, titulo: "Otro", dia: addDays(DAY, 2) });
    expect(design(await row(a, next.id))).not.toBe(design(saved));
    await as(a, () => deleteInstagramPost(next.id));
    expect((await as(a, () => getCalendarItems(DAY, DAY))).map((i) => i.title)).toContain("Publicar en Instagram «Citas»");

    await save(a, { id, diapositivas: [slide("Tres")] });
    expect(await row(a, id)).toMatchObject({ title: "Citas", image_alts: ["Tres"] });
    expect(await files(a)).toBe(1);

    await as(a, () => deleteInstagramPost(id));
    expect(await row(a, id)).toBeNull();
    expect(await files(a)).toBe(0);
  });

  it("editar uno programado le quita la programación y lo avisa", async () => {
    const { id } = await save(a, POST);
    expect(await as(a, () => scheduleInstagramPost(id))).toBeUndefined();
    expect((await save(a, { id, hora: "10:00" })).aviso).toMatch(/ya no lo está/);
    expect((await row(a, id)).scheduled_at).toBeNull();
  });
});

describe("publicar (CA-3 y CA-4)", () => {
  it("publica el carrusel una sola vez aunque haya dos pasadas a la vez", async () => {
    const { id } = await save(a, POST);
    await makeDue(id);
    await Promise.all([as(a, () => publishDue()), as(a, () => publishDue())]);
    expect(published).toHaveLength(1);
    expect(containers.at(-1)).toEqual({ media_type: "CAROUSEL", children: "c1,c2,c3", caption: POST.texto });
    expect(await row(a, id)).toMatchObject({ permalink: "https://www.instagram.com/p/abc/", scheduled_at: null, claimed_at: null, publish_error: null });
  });

  it.each([
    [400, "Instagram lo ha rechazado: No vale"],
    ["corte", UNKNOWN_RESULT],
  ] as const)("con %s queda como fallido y no se reintenta", async (answer, reason) => {
    reply = answer;
    const { id } = await save(a, POST);
    await makeDue(id);
    await as(a, () => publishDue());
    await as(a, () => publishDue());
    expect(published).toHaveLength(1);
    expect((await row(a, id)).publish_error).toContain(reason);
  });

  it("otra cuenta no puede programarlo ni borrarlo", async () => {
    const { id } = await save(a, POST);
    expect(await as(b, () => scheduleInstagramPost(id))).toHaveProperty("error");
    await as(b, () => deleteInstagramPost(id));
    expect(await row(a, id)).not.toBeNull();
    expect(await files(a)).toBeGreaterThan(0);
  });
});

describe("conexión (CA-5)", () => {
  const stored = async () => (await a.db.from("instagram_accounts").select("name, token").eq("user_id", a.id).single()).data!;
  const back = (cookie: string) => completeInstagramConnection({ code: "codigo", error: null, state: "s1", cookie, redirectUri: "http://localhost:3000/api/instagram/callback" });

  it("guarda el permiso cifrado y rechaza la vuelta de otra sesión", async () => {
    expect(await as(a, () => back(stateCookie("s1", b.id)))).toBe("caducado");
    expect(await as(a, () => back(stateCookie("s1", a.id)))).toBe("conectado");
    const { name, token } = await stored();
    expect(name).toBe("cuenta.de.prueba");
    expect(token).not.toContain("token-nuevo");
  });
});
