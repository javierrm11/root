// Cron de avisos: autorización y las pasadas de mañana y tarde, con web-push simulado (CA-52 a CA-54).
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, todayISO } from "@/lib/dates";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

const push = vi.hoisted(() => ({ sendNotification: vi.fn<(sub: { endpoint: string }, payload?: string) => Promise<{ statusCode: number }>>(async () => ({ statusCode: 201 })), setVapidDetails: vi.fn() }));
vi.mock("web-push", () => push);

let GET: (typeof import("@/app/api/cron/notificaciones/route"))["GET"];
const env = process.env;
let a: TestUser;
let b: TestUser;
const endpointA = `https://push.test/a-${randomUUID().slice(0, 8)}`;

const call = (momento: string, authorization?: string) =>
  GET(new Request(`http://localhost:3000/api/cron/notificaciones?momento=${momento}`, { headers: authorization ? { authorization } : {} }));

beforeAll(async () => {
  env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "clave-publica-falsa";
  env.VAPID_PRIVATE_KEY = "clave-privada-falsa";
  ({ GET } = await import("@/app/api/cron/notificaciones/route"));
  [a, b] = await Promise.all([createTestUser("cron-a"), createTestUser("cron-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
  await a.db.from("push_subscriptions").insert({ endpoint: endpointA, p256dh: "p", auth: "a" });
});

afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
  env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "";
  env.VAPID_PRIVATE_KEY = "";
});

beforeEach(() => push.sendNotification.mockClear());

describe("autorización (CA-52)", () => {
  it.each([undefined, "Bearer otro", `Basic ${env.CRON_SECRET}`])("responde 401 con %j", async (authorization) => {
    const { data: before } = await a.db.from("notifications").select("id");
    expect((await call("manana", authorization)).status).toBe(401);
    expect((await a.db.from("notifications").select("id")).data).toEqual(before);
  });
});

describe("pasadas (CA-53, CA-54)", () => {
  it("por la mañana vence las facturas de A, le avisa y solo le manda push a él", async () => {
    const today = todayISO();
    const { data: invA } = await a.db.from("invoices").insert({ amount: 100, issue_date: today, due_date: addDays(today, -1) }).select("id").single();
    const { data: invB } = await b.db.from("invoices").insert({ amount: 50, issue_date: today, due_date: addDays(today, 10) }).select("id").single();

    const response = await call("manana", `Bearer ${env.CRON_SECRET}`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { momento: string; usuarios: Array<{ error?: string }> };
    expect(body.momento).toBe("manana");
    expect(body.usuarios.filter((u) => u.error)).toEqual([]);

    expect((await a.db.from("invoices").select("status").eq("id", invA!.id).single()).data?.status).toBe("vencida");
    expect((await b.db.from("invoices").select("status").eq("id", invB!.id).single()).data?.status).toBe("emitida");
    const { data: notes } = await a.db.from("notifications").select("title").eq("kind", "facturas");
    expect(notes).toEqual([{ title: "Una factura ha vencido" }]);

    const endpoints = push.sendNotification.mock.calls.map(([sub]) => sub.endpoint);
    expect(endpoints).toContain(endpointA);
    // Los avisos de A solo van a su dispositivo.
    for (const [sub, payload] of push.sendNotification.mock.calls) {
      if (String(payload).includes("Una factura ha vencido")) expect(sub.endpoint).toBe(endpointA);
    }
  });

  it("por la tarde avisa de lo que queda del plan", async () => {
    await a.db.from("study_tasks").insert({ day: todayISO(), title: "Repasar tema 1" });
    const response = await call("tarde", `Bearer ${env.CRON_SECRET}`);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { momento: string }).momento).toBe("tarde");
    const { data } = await a.db.from("notifications").select("title").eq("kind", "plan");
    expect(data).toEqual([{ title: "Te queda 1 tarea del plan de hoy" }]);
  });
});

// Spec 015 (CA-13): el resumen de la mañana suma los posts de LinkedIn pendientes de hoy, bajo «Grabar o publicar hoy».
describe("posts de LinkedIn en el resumen de la mañana (CA-13)", () => {
  let withSwitch: TestUser;
  let withoutSwitch: TestUser;
  const posts = (suffix: string) => ({
    today: `LinkedIn hoy ${suffix}`,
    tomorrow: `LinkedIn mañana ${suffix}`,
    done: `LinkedIn publicado ${suffix}`,
  });
  const names = { on: posts("con"), off: posts("sin") };

  /** Un pendiente de hoy, un pendiente de mañana y uno ya publicado hoy. */
  async function seedPosts(user: TestUser, titles: ReturnType<typeof posts>) {
    const today = todayISO();
    const { error } = await user.db.from("linkedin_posts").insert([
      { title: titles.today, body: "Texto", publish_date: today, publish_time: "14:30" },
      { title: titles.tomorrow, body: "Texto", publish_date: addDays(today, 1), publish_time: "16:45" },
      { title: titles.done, body: "Texto", publish_date: today, publish_time: "11:20", published_at: new Date().toISOString() },
    ]);
    if (error) throw error;
  }

  beforeAll(async () => {
    [withSwitch, withoutSwitch] = await Promise.all([createTestUser("cron-li-on"), createTestUser("cron-li-off")]);
    await Promise.all([quietOff(withSwitch, { contenido: true }), quietOff(withoutSwitch, { contenido: false })]);
    await Promise.all([seedPosts(withSwitch, names.on), seedPosts(withoutSwitch, names.off)]);
  });
  afterAll(async () => {
    await Promise.all([deleteTestUser(withSwitch), deleteTestUser(withoutSwitch)]);
  });

  const summaries = async (user: TestUser) =>
    ((await user.db.from("notifications").select("title, body").eq("title", "Buenos días · hoy en root")).data ?? []) as Array<{ title: string; body: string }>;

  it("CA-13: con el interruptor, el resumen incluye «LinkedIn: «T» a las <hora>» solo del pendiente de hoy", async () => {
    const response = await call("manana", `Bearer ${env.CRON_SECRET}`);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { usuarios: Array<{ error?: string }> }).usuarios.filter((u) => u.error)).toEqual([]);

    const [summary, ...rest] = await summaries(withSwitch);
    expect(rest).toEqual([]);
    expect(summary.body).toContain(`LinkedIn: «${names.on.today}» a las 14:30`);
    expect(summary.body).not.toContain(names.on.tomorrow);
    expect(summary.body).not.toContain(names.on.done);
    expect(summary.body).not.toContain("16:45");
    expect(summary.body).not.toContain("11:20");
  });

  it("CA-13: sin el interruptor «Grabar o publicar hoy», no incluye nada de LinkedIn", async () => {
    const response = await call("manana", `Bearer ${env.CRON_SECRET}`);
    expect(response.status).toBe(200);
    const all = JSON.stringify((await withoutSwitch.db.from("notifications").select("title, body")).data ?? []);
    expect(all).not.toContain("LinkedIn");
    for (const title of Object.values(names.off)) expect(all).not.toContain(title);
  });
});
