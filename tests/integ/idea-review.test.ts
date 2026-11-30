// Valoración de ideas con Claude (spec 001): herramientas MCP, acciones, check de Postgres y RLS.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { applyClaudeScores, convertIdea } from "@/features/proyectos/actions";
import { getIdeas } from "@/features/proyectos/queries";
import { IDEA_CRITERIA } from "@/lib/constants";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("idea-a"), createTestUser("idea-b")]);
  await Promise.all([quietOff(a), quietOff(b)]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const all = (n: number) => Object.fromEntries(IDEA_CRITERIA.map((c) => [c.key, n]));

/** Llama a una herramienta como lo hace la ruta MCP: valida la entrada y la ejecuta con la sesión del usuario. */
function call(user: TestUser, name: string, args: Record<string, unknown>) {
  const tool = MCP_TOOLS.find((t) => t.name === name)!;
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Record<string, unknown>>;
}

async function newIdea(user: TestUser, fields: Record<string, unknown> = {}) {
  const { data, error } = await user.db
    .from("ideas")
    .insert({ title: `Idea ${randomUUID().slice(0, 8)}`, description: "Apuntes con IA", pain: 8, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
const read = async (user: TestUser, id: string) => (await user.db.from("ideas").select("*").eq("id", id).single()).data!;
const notices = async (user: TestUser) => (await user.db.from("notifications").select("kind, title, url")).data!;

describe("ver_idea (CA-5, CA-6)", () => {
  it("devuelve la idea, sus notas, los criterios y sin valoración anterior", async () => {
    const idea = await newIdea(a);
    const result = await call(a, "ver_idea", { idea_id: idea.id });
    expect(result).toMatchObject({
      id: idea.id,
      titulo: idea.title,
      descripcion: "Apuntes con IA",
      convertida_en_proyecto: false,
      valoracion_anterior: null,
    });
    expect(result.notas).toEqual({ ...all(5), pain: 8 });
    expect(result.criterios).toEqual(IDEA_CRITERIA.map((c) => ({ clave: c.key, nombre: c.label, peso: c.weight })));
    expect(typeof result.nota).toBe("number");
  });

  it("una idea ajena o inexistente: «Idea no encontrada», sin cambios ni avisos", async () => {
    const idea = await newIdea(a);
    const before = await notices(a);
    for (const id of [idea.id, randomUUID()]) {
      expect(await call(b, "ver_idea", { idea_id: id })).toEqual({ error: "Idea no encontrada" });
      expect(await call(b, "guardar_valoracion_idea", { idea_id: id, valoracion: "x", notas: all(2) })).toEqual({
        error: "Idea no encontrada",
      });
    }
    expect(await read(a, idea.id)).toEqual(idea);
    expect(await notices(b)).toEqual([]);
    expect(await notices(a)).toEqual(before);
  });
});

describe("guardar_valoracion_idea (CA-10, CA-11, CA-12)", () => {
  it("guarda la valoración sin tocar lo del usuario, avisa y la sustituye al repetir", async () => {
    const { data: project } = await a.db.from("projects").insert({ name: "P" }).select("id").single();
    const idea = await newIdea(a, { project_id: project!.id });

    const result = await call(a, "guardar_valoracion_idea", { idea_id: idea.id, valoracion: "## Veredicto\nSí", notas: all(7) });
    expect(result.mensaje).toEqual(expect.stringContaining("Valoración guardada"));
    const first = await read(a, idea.id);
    expect(first.claude_review).toBe("## Veredicto\nSí");
    expect(first.claude_scores).toEqual(all(7));
    expect(Math.abs(Date.now() - Date.parse(first.claude_review_at))).toBeLessThan(60_000);
    const untouched = ["title", "description", "project_id", ...IDEA_CRITERIA.map((c) => c.key)];
    for (const column of untouched) expect(first[column], column).toEqual(idea[column]);
    expect(await notices(a)).toContainEqual({
      kind: "claude",
      title: `Claude ha valorado tu idea «${idea.title}»`,
      url: "/proyectos/ideas",
    });

    await call(a, "guardar_valoracion_idea", { idea_id: idea.id, valoracion: "Otra", notas: all(3) });
    const second = await read(a, idea.id);
    expect(second.claude_review).toBe("Otra");
    expect(second.claude_scores).toEqual(all(3));
    expect(Date.parse(second.claude_review_at)).toBeGreaterThan(Date.parse(first.claude_review_at));
  });
});

describe("pantalla y acciones (CA-14, CA-15, CA-18, CA-21)", () => {
  it("el orden usa las notas del usuario hasta aplicar las de Claude", async () => {
    const user = await createTestUser("idea-orden");
    try {
      const low = await newIdea(user, all(2));
      const high = await newIdea(user, all(6));
      await call(user, "guardar_valoracion_idea", { idea_id: low.id, valoracion: "Buena", notas: all(9) });
      const order = () => runAsUser(user.email, getIdeas).then((ideas) => ideas.map((i) => i.id));
      expect(await order()).toEqual([high.id, low.id]);

      const before = await read(user, low.id);
      expect(await runAsUser(user.email, () => applyClaudeScores(low.id))).toBeUndefined();
      const after = await read(user, low.id);
      expect(after).toEqual({ ...before, ...all(9) });
      expect(await order()).toEqual([low.id, high.id]);
    } finally {
      await deleteTestUser(user);
    }
  });

  it("sin valoración no se puede aplicar", async () => {
    const idea = await newIdea(a);
    expect(await runAsUser(a.email, () => applyClaudeScores(idea.id))).toEqual({ error: "Esta idea no tiene notas de Claude" });
    expect(await read(a, idea.id)).toEqual(idea);
  });

  it("convertir en proyecto no copia la valoración y la idea la conserva", async () => {
    const idea = await newIdea(a);
    await call(a, "guardar_valoracion_idea", { idea_id: idea.id, valoracion: "Secreta", notas: all(4) });
    // convertIdea acaba con el redirect de Next a la ficha del proyecto.
    await expect(runAsUser(a.email, () => convertIdea(idea.id))).rejects.toMatchObject({ digest: expect.stringContaining("/proyectos/proyecto/") });
    const converted = await read(a, idea.id);
    expect(converted.claude_review).toBe("Secreta");
    expect(converted.claude_scores).toEqual(all(4));
    const { data: project } = await a.db.from("projects").select("*").eq("id", converted.project_id).single();
    expect(project).toMatchObject({ name: idea.title, description: idea.description });
    expect(JSON.stringify(project)).not.toContain("Secreta");
  });
});

describe("base de datos y RLS (CA-22, CA-23)", () => {
  it("rechaza una valoración incompleta o unas notas que no son un objeto", async () => {
    const idea = await newIdea(a);
    const now = new Date().toISOString();
    for (const bad of [
      { claude_review: "x", claude_review_at: now },
      { claude_review: "x", claude_scores: all(5) },
      { claude_review: "x", claude_scores: [1, 2], claude_review_at: now },
    ]) {
      const { error } = await a.db.from("ideas").update(bad).eq("id", idea.id);
      expect(error?.code, JSON.stringify(bad)).toBe("23514");
    }
  });

  it("B no ve las ideas ni las valoraciones de A", async () => {
    const idea = await newIdea(a);
    await call(a, "guardar_valoracion_idea", { idea_id: idea.id, valoracion: "De A", notas: all(5) });
    const { data } = await b.db.from("ideas").select("claude_review");
    expect(data).toEqual([]);
  });
});
