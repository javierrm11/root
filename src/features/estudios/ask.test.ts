import { describe, expect, it } from "vitest";
import { ASK_FIELDS, MAX_EXTRA, MAX_MESSAGE, buildPrompt, claudeUrl, cleanValues, describeRequest, deviceOf } from "./ask";

const ctx = { subject: "Grafos", subjectId: "S", topic: "Árboles", topicId: "T", typeName: "Kruskal", typeId: "X" };

describe("mensajes (CA-1)", () => {
  it.each([
    ["types", ["topic_id T", "leer_archivo", "guardar_tipos_ejercicio"]],
    ["guide", ["exercise_type_id X", "«Kruskal»", "guardar_guia", "ver_pagina"]],
    ["practice", ["exercise_type_id X", "resultados_practica", "crear_practica", "guardar_figura_dibujo"]],
    ["plan", ["ver_calendario", "tiempo_estudio", "crear_plan_estudio"]],
    ["subject", ["subject_id S", "asignatura"]],
  ] as const)("%s", (kind, parts) => {
    const text = buildPrompt(kind, ctx);
    expect(text.startsWith("Con root:")).toBe(true);
    for (const part of parts) expect(text).toContain(part);
    expect(text).not.toContain("undefined");
  });

  it("lleva lo elegido y el texto libre", () => {
    const text = buildPrompt("practice", ctx, { modalidad: "desarrollo", cantidad: "1", dificultad: "examen", fallos: "no", figuras: "no" }, "sin pesos negativos");
    expect(text).toContain("1 ejercicio de desarrollo, del nivel del examen");
    expect(text).not.toContain("resultados_practica");
    expect(text).not.toContain("ver_pagina");
    expect(text).toContain("Además: sin pesos negativos");
    expect(buildPrompt("plan", ctx, { desde: "2026-12-01", descanso: "finde" })).toMatch(/2026-12-01.*fines de semana/);
  });

  it("cambia lo que no vale por lo de siempre", () => {
    expect(cleanValues("practice", { modalidad: "oral", cantidad: "99" })).toMatchObject({ modalidad: "test", cantidad: "5" });
    expect(Object.keys(cleanValues("guide", { otra: "x" }))).toEqual(ASK_FIELDS.guide.map((f) => f.name));
  });

  it("resume una petición guardada", () => {
    expect(describeRequest("practice", { cantidad: "10", dificultad: "dificil" }, "pila")).toBe("Test · 10 ejercicios · Difícil · pila");
  });
});

describe("enlace (CA-2, CA-3)", () => {
  const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";

  it("distingue ordenador de iPad e iPhone", () => {
    expect(deviceOf(windows, 0)).toBe("desktop");
    expect(deviceOf(mac, 0)).toBe("desktop");
    expect(deviceOf(mac, 5)).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe("mobile");
  });

  it("abre Claude de escritorio o claude.ai, con el texto codificado", () => {
    expect(claudeUrl("Con root: á & b", "desktop")).toBe("claude://claude.ai/new?q=Con%20root%3A%20%C3%A1%20%26%20b");
    expect(claudeUrl("x", "mobile")).toBe("https://claude.ai/new?q=x");
  });

  it("el mensaje nunca pasa del tope", () => {
    const long = buildPrompt("plan", ctx, {}, "a".repeat(50_000));
    expect(long.length).toBeLessThan(MAX_EXTRA + 2000);
    expect(long.length).toBeLessThan(MAX_MESSAGE);
  });
});
