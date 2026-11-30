// Esquemas zod y herramientas MCP: módulos con `server-only` (usa el stub de vitest).
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CLAUDE_PROMPTS } from "@/features/estudios/logic";
import { StudyTaskInput } from "@/features/estudios/plan";
import { ExerciseTypeInput, PracticeItemInput } from "@/features/estudios/practice";
import { MCP_TOOLS } from "@/features/mcp/tools";

describe("herramientas MCP (CA-10, CA-11, CA-12)", () => {
  it("nombres únicos en snake_case, con descripción y entrada z.object", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const tool of MCP_TOOLS) {
      expect(tool.name).toMatch(/^[a-z_]+$/);
      expect(tool.description.trim()).not.toBe("");
      expect(tool.input).toBeInstanceOf(z.ZodObject);
    }
  });

  it("las herramientas que citan los mensajes de «Pedir a Claude» existen", () => {
    const ctx = { subject: "Álgebra", topic: "Tema 1", topicId: "t", typeId: "x", typeName: "Tipo" };
    const prompts = [
      CLAUDE_PROMPTS.plan(),
      CLAUDE_PROMPTS.types(ctx),
      CLAUDE_PROMPTS.guide(ctx),
      CLAUDE_PROMPTS.practice(ctx, "test"),
    ].join(" ");
    const cited = new Set(prompts.match(/\b[a-z]+(?:_[a-z]+)+\b/g)?.filter((n) => !n.endsWith("_id")));
    const names = new Set(MCP_TOOLS.map((t) => t.name));
    expect([...cited].sort()).toEqual(
      ["crear_plan_estudio", "crear_practica", "guardar_guia", "guardar_tipos_ejercicio", "leer_archivo", "resultados_practica", "ver_calendario"],
    );
    for (const name of cited) expect(names, name).toContain(name);
  });
});

describe("esquemas de estudio (CA-33)", () => {
  it("StudyTaskInput", () => {
    expect(StudyTaskInput.parse({ dia: "2026-11-29", titulo: "Repasar" }).tipo).toBe("estudiar");
    for (const bad of [
      { dia: "29/11/2026", titulo: "x" },
      { dia: "2026-11-29", titulo: "" },
      { dia: "2026-11-29", titulo: "x".repeat(201) },
      { dia: "2026-11-29", titulo: "x", tipo: "dormir" },
    ]) {
      expect(StudyTaskInput.safeParse(bad).success, JSON.stringify(bad).slice(0, 60)).toBe(false);
    }
  });

  it("ExerciseTypeInput", () => {
    expect(ExerciseTypeInput.safeParse({ nombre: "Kruskal" }).success).toBe(true);
    expect(ExerciseTypeInput.safeParse({ nombre: "" }).success).toBe(false);
    expect(ExerciseTypeInput.safeParse({ nombre: "Kruskal", cantidad: -1 }).success).toBe(false);
  });

  it("PracticeItemInput", () => {
    const ok = { enunciado: "¿2+2?", solucion: "4" };
    expect(PracticeItemInput.safeParse(ok).success).toBe(true);
    expect(PracticeItemInput.safeParse({ ...ok, opciones: ["a", "b"] }).success).toBe(true);
    expect(PracticeItemInput.safeParse({ ...ok, opciones: ["a"] }).success).toBe(false);
    expect(PracticeItemInput.safeParse({ ...ok, opciones: ["a", "b", "c", "d", "e", "f", "g"] }).success).toBe(false);
    expect(PracticeItemInput.safeParse({ ...ok, enunciado: "" }).success).toBe(false);
  });
});
