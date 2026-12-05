import { describe, expect, it } from "vitest";
import {
  ASK_FIELDS,
  MAX_EXTRA,
  MAX_MESSAGE,
  buildPrompt,
  claudeUrl,
  cleanValues,
  describeRequest,
  deviceOf,
  savedValues,
  visibleFields,
} from "./ask";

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

// ─── Spec 011: resumen del tema ─────────────────────────────────

describe("resumen del tema: mensaje (spec 011, CA-1, CA-2)", () => {
  const sin = { subject: "Grafos", topic: "Árboles", topicId: "T", hasSummary: false };
  const con = { ...sin, hasSummary: true };
  const AMPLIAR = "Amplía el resumen que hay: conserva lo que vale y añade lo que falte.";
  const REHACER = "Hazlo de nuevo desde cero.";
  const FIGURAS =
    "Si una figura ayuda (esquema, gráfica, tabla…), ponla: recórtala de los PDF del tema con ver_pagina y guardar_figura_recorte, " +
    "o dibújala con guardar_figura_dibujo, en los dos casos con topic_id T, y pega el texto que te devuelva.";

  it("CA-1: sin resumen y con lo de siempre, lee la teoría y los boletines, sin frase de modo (aunque venga modo: rehacer)", () => {
    const text = buildPrompt("summary", sin, { modo: "rehacer" });
    expect(text.startsWith("Con root:")).toBe(true);
    for (const part of [
      "topic_id T",
      "ver_resumen_tema",
      "guardar_resumen_tema",
      "Lee la teoría y los boletines del tema con leer_archivo.",
      "De extensión normal: todos los apartados, sin relleno.",
      "Con algún ejemplo práctico corto donde ayude.",
      FIGURAS,
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("Amplía el resumen que hay");
    expect(text).not.toContain(REHACER);
    expect(text).not.toContain("undefined");
  });

  it("CA-1: el mensaje nombra el tema y la asignatura y pide usar solo figuras de las herramientas", () => {
    const text = buildPrompt("summary", sin);
    expect(text.startsWith("Con root: hazme un resumen para estudiar del tema «Árboles» de Grafos (topic_id T).")).toBe(true);
    expect(text).toContain("Mira antes con ver_resumen_tema lo que hay: el resumen actual, sus figuras y los archivos del tema.");
    expect(text).toContain("Usa solo imágenes figura:<id> que te devuelvan las herramientas, nunca enlaces de internet.");
    expect(text).toContain("Guárdalo con guardar_resumen_tema: sustituye al anterior, así que manda el texto completo.");
  });

  it("CA-2: con resumen y modo ampliar, pide ampliar el que hay", () => {
    const text = buildPrompt("summary", con, { modo: "ampliar" });
    expect(text).toContain(AMPLIAR);
    expect(text).not.toContain(REHACER);
  });

  it("CA-2: con resumen y modo rehacer, pide hacerlo desde cero", () => {
    const text = buildPrompt("summary", con, { modo: "rehacer" });
    expect(text).toContain(REHACER);
    expect(text).not.toContain(AMPLIAR);
  });

  it("CA-2: corto, sin ejemplos, solo la teoría y sin figuras, con el texto libre", () => {
    const text = buildPrompt("summary", con, { figuras: "no", fuentes: "teoria", extension: "corto", practicos: "no" }, "solo el 3");
    expect(text).toContain("Lee solo la teoría del tema con leer_archivo.");
    expect(text).toContain("Corto: solo lo esencial.");
    expect(text).toContain("Sin ejemplos prácticos.");
    expect(text).toContain("Además: solo el 3");
    expect(text).not.toContain("ver_pagina");
    expect(text).not.toContain("Lee la teoría y los boletines");
  });

  it("CA-2: completo y con un ejemplo por apartado", () => {
    const text = buildPrompt("summary", con, { extension: "completo", practicos: "muchos" });
    expect(text).toContain("Completo: todo el temario, con detalle.");
    expect(text).toContain("Con un ejemplo práctico resuelto en cada apartado.");
  });

  it("CA-2: las frases van en el orden de la spec", () => {
    const text = buildPrompt("summary", con, { modo: "rehacer" }, "solo el 3");
    const order = [
      "Con root: hazme un resumen",
      "Mira antes con ver_resumen_tema",
      REHACER,
      "Lee la teoría y los boletines del tema con leer_archivo.",
      "Sobre todo teoría.",
      "De extensión normal: todos los apartados, sin relleno.",
      "Con algún ejemplo práctico corto donde ayude.",
      "En Markdown, con un título por apartado y las fórmulas en LaTeX ($…$).",
      "Usa solo imágenes figura:<id>",
      "Guárdalo con guardar_resumen_tema",
      FIGURAS,
      "Además: solo el 3",
    ];
    const positions = order.map((part) => text.indexOf(part));
    for (const [i, part] of order.entries()) expect(positions[i], part).toBeGreaterThanOrEqual(0);
    expect(positions).toEqual([...positions].sort((x, y) => x - y));
  });
});

describe("resumen del tema: campos y «Usados antes» (spec 011, CA-3)", () => {
  it("CA-3: los cinco campos, con sus etiquetas, y lo que no vale pasa a lo de siempre", () => {
    expect(ASK_FIELDS.summary.map((f) => f.label)).toEqual(["Qué hacer con el resumen actual", "Extensión", "Ejemplos prácticos", "Figuras", "Qué leer"]);
    const values = cleanValues("summary", { extension: "xx", otra: "y" });
    expect(Object.keys(values)).toEqual(["modo", "extension", "practicos", "figuras", "fuentes"]);
    expect(values).toEqual({ modo: "ampliar", extension: "normal", practicos: "algunos", figuras: "si", fuentes: "todo" });
  });

  it("CA-3: savedValues no guarda el modo", () => {
    const saved = savedValues("summary", { modo: "rehacer" });
    expect(saved).not.toHaveProperty("modo");
    expect(saved).toEqual({ extension: "normal", practicos: "algunos", figuras: "si", fuentes: "todo" });
  });

  it("CA-3: describeRequest enseña siempre la extensión y nunca el modo", () => {
    expect(describeRequest("summary", {}, "")).toBe("Normal");
    expect(describeRequest("summary", { extension: "completo", practicos: "muchos", modo: "rehacer" }, "lo del apartado 3")).toBe(
      "Completo · Uno por apartado · lo del apartado 3",
    );
  });

  it("CA-3: «Qué hacer con el resumen actual» solo sale si el tema ya tiene resumen", () => {
    const names = (hasSummary?: boolean) => visibleFields("summary", { topic: "Árboles", topicId: "T", hasSummary }).map((f) => f.name);
    expect(names(true)).toEqual(["modo", "extension", "practicos", "figuras", "fuentes"]);
    expect(names(false)).toEqual(["extension", "practicos", "figuras", "fuentes"]);
    expect(names(undefined)).toEqual(["extension", "practicos", "figuras", "fuentes"]);
  });

  it("CA-3: la guía sigue contando los ejemplos como número", () => {
    expect(describeRequest("guide", { nivel: "detallada", ejemplos: "2" }, "")).toBe("Muy explicada · 2 ejemplos");
  });
});
