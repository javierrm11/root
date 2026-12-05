// Esquemas zod y herramientas MCP: módulos con `server-only` (usa el stub de vitest).
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildPrompt } from "@/features/estudios/ask";
import { StudyTaskInput } from "@/features/estudios/plan";
import { STUDY_TASK_KINDS, keysOf } from "@/lib/constants";
import { ExerciseTypeInput, PracticeItemInput } from "@/features/estudios/practice";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { ideaReviewPrompt } from "@/features/proyectos/logic";

describe("sin flashcards (spec 008, CA-5, CA-7, CA-8)", () => {
  it("el tipo «flashcards» ya no es un tipo de tarea del plan", () => {
    expect(keysOf(STUDY_TASK_KINDS)).not.toContain("flashcards");
    const task = { dia: "2026-12-10", titulo: "Repasar", tipo: "flashcards" };
    expect(StudyTaskInput.safeParse(task).success).toBe(false);
    expect(StudyTaskInput.safeParse({ ...task, tipo: "repasar" }).success).toBe(true);
  });

  it("ni «Pedir el plan» ni la herramienta del plan hablan de flashcards", () => {
    const ctx = { subject: "Álgebra", topic: "Tema 1", topicId: "t", typeId: "x", typeName: "Tipo" };
    expect(buildPrompt("plan", ctx).toLowerCase()).not.toContain("flashcard");
    const tool = MCP_TOOLS.find((t) => t.name === "crear_plan_estudio");
    expect(tool?.description.toLowerCase()).not.toContain("flashcard");
  });
});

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

  // Spec 011 (CA-4) amplía este test de la spec 002: el resumen del tema cita dos herramientas más.
  it("CA-4 (spec 011): las herramientas que citan los mensajes de «Pedir a Claude» existen", () => {
    const ctx = { subject: "Álgebra", topic: "Tema 1", topicId: "t", typeId: "x", typeName: "Tipo" };
    const prompts = (["plan", "types", "guide", "practice", "summary"] as const).map((kind) => buildPrompt(kind, ctx)).join(" ");
    const cited = new Set(prompts.match(/\b[a-z]+(?:_[a-z]+)+\b/g)?.filter((n) => !n.endsWith("_id")));
    const names = new Set(MCP_TOOLS.map((t) => t.name));
    expect([...cited].sort()).toEqual(
      [
        "crear_plan_estudio",
        "crear_practica",
        "guardar_figura_dibujo",
        "guardar_figura_recorte",
        "guardar_guia",
        "guardar_resumen_tema",
        "guardar_tipos_ejercicio",
        "leer_archivo",
        "resultados_practica",
        "tiempo_estudio",
        "ver_calendario",
        "ver_pagina",
        "ver_resumen_tema",
      ],
    );
    for (const name of cited) expect(names, name).toContain(name);
  });
});

describe("resumen del tema (spec 011)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const issue = (result: { success: boolean; error?: { issues: Array<{ message: string }> } }) => result.error?.issues[0]?.message;

  it("CA-4: guardar_resumen_tema rechaza un resumen vacío, de solo espacios o de más de 50 000 caracteres", () => {
    const input = find("guardar_resumen_tema").input;
    for (const resumen of ["", "   "]) {
      const result = input.safeParse({ topic_id: uuid, resumen });
      expect(result.success, JSON.stringify(resumen)).toBe(false);
      expect(issue(result)).toBe("El resumen está vacío");
    }
    const long = input.safeParse({ topic_id: uuid, resumen: "a".repeat(50_001) });
    expect(long.success).toBe(false);
    expect(issue(long)).toBe("El resumen es demasiado largo (máx. 50 000 caracteres)");
  });

  it("CA-4: guardar_resumen_tema acepta 50 000 caracteres (sin contar los espacios de los extremos)", () => {
    const input = find("guardar_resumen_tema").input;
    expect(input.safeParse({ topic_id: uuid, resumen: "a".repeat(50_000) }).success).toBe(true);
    const parsed = input.parse({ topic_id: uuid, resumen: `  ${"a".repeat(50_000)}
` }) as { resumen: string };
    expect(parsed.resumen).toBe("a".repeat(50_000));
  });

  it("CA-4: guardar_resumen_tema y ver_resumen_tema rechazan un topic_id que no es uuid", () => {
    expect(find("guardar_resumen_tema").input.safeParse({ topic_id: "123", resumen: "## Tema" }).success).toBe(false);
    expect(find("ver_resumen_tema").input.safeParse({ topic_id: "123" }).success).toBe(false);
    expect(find("ver_resumen_tema").input.safeParse({ topic_id: uuid }).success).toBe(true);
  });

  it("CA-9: las herramientas de figuras aceptan topic_id en vez de exercise_type_id", () => {
    const crop = { file_id: uuid, pagina: 1, recorte: { x: 0, y: 0, ancho: 1, alto: 0.5 }, descripcion: "Esquema" };
    expect(find("guardar_figura_recorte").input.safeParse({ ...crop, topic_id: uuid }).success).toBe(true);
    expect(find("guardar_figura_recorte").input.safeParse({ ...crop, exercise_type_id: uuid }).success).toBe(true);
    expect(find("guardar_figura_dibujo").input.safeParse({ topic_id: uuid, svg, descripcion: "Esquema" }).success).toBe(true);
    expect(find("guardar_figura_dibujo").input.safeParse({ exercise_type_id: uuid, svg, descripcion: "Esquema" }).success).toBe(true);
    expect(find("guardar_figura_dibujo").input.safeParse({ topic_id: "123", svg, descripcion: "Esquema" }).success).toBe(false);
  });

  it("CA-12: la descripción de asignatura manda a ver_resumen_tema para leer el resumen", () => {
    expect(find("asignatura").description).toContain("el resumen se lee con ver_resumen_tema");
  });
});

describe("valoración de ideas (spec 001, CA-7)", () => {
  it("las herramientas que cita el mensaje existen", () => {
    const names = new Set(MCP_TOOLS.map((t) => t.name));
    const cited = ideaReviewPrompt({ id: "x", title: "T" }).match(/\b[a-z]+(?:_[a-z]+)+\b/g)!;
    for (const name of cited.filter((n) => n !== "idea_id")) expect(names, name).toContain(name);
  });

  it("guardar_valoracion_idea rechaza un idea_id que no es uuid", () => {
    const tool = MCP_TOOLS.find((t) => t.name === "guardar_valoracion_idea")!;
    const notas = { pain: 5, market: 5, monetization: 5, competition: 5, speed: 5, fit: 5, advantage: 5 };
    expect(tool.input.safeParse({ idea_id: "123", valoracion: "ok", notas }).success).toBe(false);
    expect(tool.input.safeParse({ idea_id: "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e", valoracion: "ok", notas }).success).toBe(true);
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
