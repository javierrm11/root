// Ideas de la víspera y guion de TikTok (spec 025): guardar por MCP, elegir en la app y cuentas separadas.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { chooseVideoIdea, setVideoDays, unchooseVideo } from "@/features/contenido/actions";
import { getContentIdeas } from "@/features/contenido/queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { addDays, todayISO } from "@/lib/dates";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

// Elegir una idea abre el vídeo: fuera de una petición, redirect() lanza y aquí solo interesa lo guardado.
vi.mock("next/navigation", async (original) => ({ ...(await original<typeof import("next/navigation")>()), redirect: () => undefined }));

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("tiktok-a"), createTestUser("tiktok-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([a, b].map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
const call = (user: TestUser, name: string, args: Record<string, unknown> = {}) => {
  const tool = MCP_TOOLS.find((t) => t.name === name)!;
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
};
const batch = (name: string) => Array.from({ length: 5 }, (_, i) => ({ titulo: `${name} ${i}`, gancho: "Mira", formato: "tutorial", por_que: "Funciona" }));
const tomorrow = addDays(todayISO(), 1);

describe("del aviso al guion", () => {
  it("sin días elegidos no hay nada que preparar; con todos, toca mañana", async () => {
    expect(await call(a, "ver_tiktok")).toMatchObject({ toca_manana: false, siguiente: null });
    const fd = new FormData();
    for (let d = 0; d < 7; d++) fd.append("days", String(d));
    expect(await runAsUser(a.email, () => setVideoDays(fd))).toBeUndefined();
    expect(await call(a, "ver_tiktok")).toMatchObject({ toca_manana: true, siguiente: { dia: tomorrow, estado: "sin_ideas" } });
  });

  it("guarda 5, no las pisa sin reemplazar, no repite y al reemplazar aparta las viejas", async () => {
    expect(await call(a, "guardar_ideas_tiktok", { ideas: batch("Uno") })).toMatchObject({ dia: tomorrow });
    expect(String((await call(a, "guardar_ideas_tiktok", { ideas: batch("Dos") })).error)).toMatch(/ya tiene ideas/);
    expect(String((await call(a, "guardar_ideas_tiktok", { ideas: batch("Uno"), reemplazar: true })).error)).toMatch(/Ya se propusieron/);
    expect(await call(a, "guardar_ideas_tiktok", { ideas: batch("Dos"), reemplazar: true })).toMatchObject({ dia: tomorrow });
    const view = await runAsUser(a.email, () => getContentIdeas());
    const slot = view.slots.find((s) => s.day === tomorrow)!;
    expect(slot.ideas.map((i) => i.title).sort()).toEqual(batch("Dos").map((i) => i.titulo));
    expect(view.unused).toHaveLength(5);
  });

  it("elegir crea el vídeo de ese día, el guion lo pasa a «Grabar» y se puede deshacer", async () => {
    const [idea, other] = (await runAsUser(a.email, () => getContentIdeas())).slots.find((s) => s.day === tomorrow)!.ideas;
    expect((await runAsUser(b.email, () => chooseVideoIdea(idea.id)))?.error).toBeTruthy();
    await runAsUser(a.email, () => chooseVideoIdea(idea.id));
    expect((await runAsUser(a.email, () => chooseVideoIdea(other.id)))?.error).toMatch(/ya tiene vídeo/);

    const plan = (await call(a, "ver_tiktok")) as { siguiente: { estado: string; video: { id: string } } };
    expect(plan.siguiente.estado).toBe("sin_guion");
    const id = plan.siguiente.video.id;
    const part = { titulo: "Gancho", segundos: 3, plano: "camara", dices: "Hola", se_ve: "Primer plano" };
    const script = { id, partes: [part, { ...part, plano: "pantalla", segundos: 20 }], preparar: ["VS Code"], descripcion: "Descripción", hashtags: ["ia", "python", "codigo", "chatgpt", "programar"] };
    expect(await call(b, "guardar_guion_video", script)).toEqual({ error: "Vídeo no encontrado" });
    expect(await call(a, "guardar_guion_video", script)).toMatchObject({ id, duracion_s: 23 });
    expect(await call(a, "ver_video", { id })).toMatchObject({ fase: "grabar", publicar: tomorrow, guion: { preparar: ["VS Code"], descripcion: "Descripción" } });

    await runAsUser(a.email, () => unchooseVideo(id));
    expect(await call(a, "ver_tiktok")).toMatchObject({ siguiente: { estado: "elegir" } });
  });
});
