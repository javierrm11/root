// Peticiones a Claude usadas y avisos al guardar (spec 006, CA-4, CA-5, CA-7 a CA-9).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteRow } from "@/features/common/actions";
import { saveRequest } from "@/features/estudios/ask-actions";
import { getClaudeRequests } from "@/features/estudios/ask-queries";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { runAsUser } from "@/lib/supabase/owner";
import { insertMinimal } from "../support/tables";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("ask-a"), createTestUser("ask-b")]);
  await quietOff(a);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);
const save = (user: TestUser, extra: string) => as(user, () => saveRequest("practice", { cantidad: "10" }, extra));

describe("usados antes", () => {
  it("no duplica, sube la repetida y deja las 10 últimas", async () => {
    await save(a, "primera");
    await save(a, "segunda");
    await save(a, "primera");
    let list = await as(a, getClaudeRequests);
    expect(list.map((r) => r.extra)).toEqual(["primera", "segunda"]);
    for (let i = 0; i < 10; i++) await save(a, `n${i}`);
    list = await as(a, getClaudeRequests);
    expect(list).toHaveLength(10);
    expect(list[0].extra).toBe("n9");
    expect(list.map((r) => r.extra)).not.toContain("segunda");
  });

  it("B no las ve ni las borra", async () => {
    const [first] = await as(a, getClaudeRequests);
    expect(await as(b, getClaudeRequests)).toEqual([]);
    await as(b, () => deleteRow("claude_requests", first.id));
    expect((await as(a, getClaudeRequests)).map((r) => r.id)).toContain(first.id);
    await as(a, () => deleteRow("claude_requests", first.id));
    expect((await as(a, getClaudeRequests)).map((r) => r.id)).not.toContain(first.id);
  });
});

describe("avisos al guardar (CA-9)", () => {
  it("la guía y los tipos avisan con enlace a su pantalla", async () => {
    const type = await insertMinimal(a.db, "exercise_types");
    const { data } = await a.db.from("exercise_types").select("topic_id, topics(subject_id)").eq("id", type.id).single();
    const subjectId = (data!.topics as unknown as { subject_id: string }).subject_id;
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = MCP_TOOLS.find((t) => t.name === name)!;
      return as(a, () => tool.run(tool.input.parse(args)));
    };
    // Spec 012: guardar_guia exige metodo.
    await call("guardar_guia", { exercise_type_id: type.id, guia: "## Pasos", metodo: "claude" });
    await call("guardar_tipos_ejercicio", { topic_id: data!.topic_id, tipos: [{ nombre: "Otro" }] });
    const { data: notices } = await a.db.from("notifications").select("url");
    expect(notices!.map((n) => n.url).sort()).toEqual([`/estudios/asignatura/${subjectId}`, `/estudios/ejercicio/${type.id}`]);
  });
});

describe("peticiones de resumen (spec 011, CA-13)", () => {
  it("CA-13: se guardan sin el modo, así que ampliar y rehacer con lo mismo son una sola fila", async () => {
    const user = await createTestUser("ask-resumen");
    try {
      const summaries = async () => (await as(user, getClaudeRequests)).filter((r) => r.kind === "summary");
      expect(await as(user, () => saveRequest("summary", { extension: "completo", modo: "ampliar" }, ""))).toBeUndefined();
      const [first] = await summaries();
      expect(first.options).toMatchObject({ extension: "completo" });
      expect(first.options).not.toHaveProperty("modo");

      expect(await as(user, () => saveRequest("summary", { extension: "completo", modo: "rehacer" }, ""))).toBeUndefined();
      const list = await summaries();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe(first.id);
      expect(list[0].options).not.toHaveProperty("modo");
      expect(new Date(list[0].used_at).getTime()).toBeGreaterThanOrEqual(new Date(first.used_at).getTime());
    } finally {
      await deleteTestUser(user);
    }
  });

  it("CA-13: la base de datos rechaza un kind que no conoce", async () => {
    const { error } = await a.db.from("claude_requests").insert({ kind: "otra" });
    expect(error).toMatchObject({ code: "23514" });
    const { error: summaryError } = await a.db.from("claude_requests").insert({ kind: "summary" });
    expect(summaryError).toBeNull();
  });
});
