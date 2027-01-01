// Esquemas zod y herramientas MCP: módulos con `server-only` (usa el stub de vitest).
import { DESIGNS } from "@/features/contenido/linkedin-design";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildPrompt } from "@/features/estudios/ask";
import { StudyTaskInput } from "@/features/estudios/plan";
import { PRACTICE_MODES, STUDY_TASK_KINDS, keysOf } from "@/lib/constants";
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

  // Spec 011 (CA-4) amplió este test de la spec 002 y la spec 012 (CA-18) lo amplía otra vez:
  // «Pedir cambios a Claude» (edit_practice) cita ver_practica y editar_practica.
  // La spec 013 (CA-4) suma los tres mensajes del currículum y sus herramientas.
  // La spec 014 (CA-4) suma el mensaje de las fórmulas del tema (ver_formulas_tema y guardar_formulas_tema).
  // La spec 016 (CA-8) suma los cinco mensajes de Empleo (job_*): citan ver_ofertas, guardar_ofertas, guardar_valoracion_oferta,
  // guardar_cv_adaptado y guardar_guion_llamada (ver_curriculum ya estaba por la spec 013).
  // La spec 017 (CA-6 y CA-7) suma el mensaje job_email, que cita guardar_correo_oferta.
  // La spec 018 (CA-5) suma el mensaje company_emails, que cita ver_empresas y guardar_correos_empresas (ver_curriculum ya estaba).
  // La spec 019 (CA-6) suma el mensaje grade_exam, que cita ver_practica y guardar_correccion_practica, y la modalidad examen de «practice».
  it("CA-4 (spec 011, 013 y 014), CA-18 (spec 012), CA-8 (spec 016), CA-7 (spec 017) y CA-5 (spec 018): las herramientas que citan los mensajes de «Pedir a Claude» existen", () => {
    const ctx = {
      subject: "Álgebra",
      topic: "Tema 1",
      topicId: "t",
      typeId: "x",
      typeName: "Tipo",
      setId: "s",
      setTitle: "Tanda",
      offerId: "o",
      offerTitle: "Backend",
      offerCompany: "Acme",
      videoDay: "2027-01-04",
      videoId: "v",
      videoTitle: "Vídeo",
    };
    const kinds = [
      "plan",
      "types",
      "guide",
      "practice",
      "summary",
      "edit_practice",
      "cv_review",
      "cv_offer",
      "cv_learn",
      "formulas",
      "job_search",
      "job_mail",
      "job_call",
      "job_rate",
      "job_adapt",
      "job_email",
      "company_emails",
      "grade_exam",
      "video_ideas",
      "video_script",
      "instagram_posts",
      "instagram_edit",
    ] as const;
    const prompts = [...kinds.map((kind) => buildPrompt(kind, ctx)), buildPrompt("practice", ctx, { modalidad: "examen" })].join(" ");
    const cited = new Set(prompts.match(/\b[a-z]+(?:_[a-z]+)+\b/g)?.filter((n) => !n.endsWith("_id")));
    const names = new Set(MCP_TOOLS.map((t) => t.name));
    expect([...cited].sort()).toEqual(
      [
        "crear_plan_estudio",
        "crear_practica",
        "editar_practica",
        "guardar_consejo_curriculum",
        "guardar_correccion_practica",
        "guardar_correo_oferta",
        "guardar_correos_empresas",
        "guardar_cv_adaptado",
        "guardar_figura_dibujo",
        "guardar_figura_recorte",
        "guardar_formulas_tema",
        "guardar_guia",
        "guardar_guion_llamada",
        "guardar_guion_video",
        "guardar_ideas_tiktok",
        "guardar_ofertas",
        "guardar_post_instagram",
        "guardar_resumen_tema",
        "guardar_tipos_ejercicio",
        "guardar_valoracion_oferta",
        "leer_archivo",
        "resultados_practica",
        "tiempo_estudio",
        "ver_calendario",
        "ver_curriculum",
        "ver_empresas",
        "ver_formulas_tema",
        "ver_ofertas",
        "ver_pagina",
        "ver_pagina_curriculum",
        "ver_posts_instagram",
        "ver_practica",
        "ver_resumen_tema",
        "ver_tiktok",
        "ver_video",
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

// ─── Spec 012: método de la guía, títulos y edición de tandas ──────
describe("método de la profesora, títulos y edición de tandas (spec 012)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const other = "7c1d2f3a-5b6c-4d7e-8f90-a1b2c3d4e5f6";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const item = { enunciado: "¿2+2?", opciones: ["3", "4"], correcta: 1, solucion: "4" };

  it("CA-4: guardar_guia exige metodo, que solo puede ser «profesora» o «claude»", () => {
    const input = find("guardar_guia").input;
    expect(input.safeParse({ exercise_type_id: uuid, guia: "## Pasos" }).success).toBe(false);
    expect(input.safeParse({ exercise_type_id: uuid, guia: "## Pasos", metodo: "otro" }).success).toBe(false);
    expect(input.safeParse({ exercise_type_id: uuid, guia: "## Pasos", metodo: "claude" }).success).toBe(true);
    expect(input.safeParse({ exercise_type_id: uuid, guia: "## Pasos", metodo: "profesora", fuente: "Tema 3.pdf, pág. 12" }).success).toBe(true);
  });

  it("CA-4: guardar_guia admite fuente de hasta 300 letras (recortada) y rechaza 301", () => {
    const input = find("guardar_guia").input;
    const base = { exercise_type_id: uuid, guia: "## Pasos", metodo: "claude" };
    expect(input.safeParse({ ...base, fuente: "a".repeat(300) }).success).toBe(true);
    expect(input.safeParse({ ...base, fuente: "a".repeat(301) }).success).toBe(false);
    expect((input.parse({ ...base, fuente: "  Tema 3  " }) as { fuente: string }).fuente).toBe("Tema 3");
  });

  it("CA-4: guardar_guia deja pasar «profesora» sin fuente: lo comprueba la acción, que da el mensaje", () => {
    const input = find("guardar_guia").input;
    expect(input.safeParse({ exercise_type_id: uuid, guia: "## Pasos", metodo: "profesora" }).success).toBe(true);
  });

  it("CA-8: crear_practica exige titulo (1–120 letras, recortado)", () => {
    const input = find("crear_practica").input;
    const base = { exercise_type_id: uuid, modalidad: "test", ejercicios: [item] };
    expect(input.safeParse(base).success).toBe(false);
    for (const titulo of ["", "   ", "a".repeat(121)]) expect(input.safeParse({ ...base, titulo }).success, JSON.stringify(titulo).slice(0, 20)).toBe(false);
    expect(input.safeParse({ ...base, titulo: "a".repeat(120) }).success).toBe(true);
    expect((input.parse({ ...base, titulo: "  Kruskal 1  " }) as { titulo: string }).titulo).toBe("Kruskal 1");
  });

  it("CA-11: ver_practica pide un practice_set_id uuid", () => {
    const input = find("ver_practica").input;
    expect(input.safeParse({ practice_set_id: "123" }).success).toBe(false);
    expect(input.safeParse({}).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid }).success).toBe(true);
  });

  it("CA-13: editar_practica no tiene campo de modalidad", () => {
    const input = find("editar_practica").input;
    expect(Object.keys(input.shape)).toEqual(["practice_set_id", "titulo", "ejercicios"]);
    const parsed = input.parse({ practice_set_id: uuid, titulo: "Nuevo", modalidad: "desarrollo" });
    expect(parsed).not.toHaveProperty("modalidad");
  });

  it("CA-12: editar_practica acepta ejercicios con id opcional (uuid), de 1 a 15, y un título de 1 a 120", () => {
    const input = find("editar_practica").input;
    expect(input.safeParse({ practice_set_id: "123", titulo: "x" }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, ejercicios: [item, { ...item, id: other }] }).success).toBe(true);
    expect(input.safeParse({ practice_set_id: uuid, ejercicios: [{ ...item, id: "1" }] }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, ejercicios: [] }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, ejercicios: Array.from({ length: 16 }, () => item) }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, titulo: "" }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, titulo: "a".repeat(121) }).success).toBe(false);
  });
});

// ─── Spec 013: currículum ───────────────────────────────────────
describe("currículum (spec 013)", () => {
  const NO_INVENT = "No inventes experiencia, títulos ni cifras que no estén en mi CV o en la app: si te falta un dato, pregúntamelo.";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };

  it("CA-5: ver_curriculum no pide nada", () => {
    expect(find("ver_curriculum").input.safeParse({}).success).toBe(true);
  });

  it("CA-6: ver_pagina_curriculum pide una página entera desde 1", () => {
    const input = find("ver_pagina_curriculum").input;
    for (const bad of [{}, { pagina: 0 }, { pagina: 1.5 }]) expect(input.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(input.safeParse({ pagina: 1 }).success).toBe(true);
  });

  it("CA-7: guardar_consejo_curriculum valida el tipo y las longitudes", () => {
    const input = find("guardar_consejo_curriculum").input;
    const ok = { tipo: "mejora", titulo: "Título", texto: "## Texto" };
    expect(input.safeParse(ok).success).toBe(true);
    expect(input.safeParse({ ...ok, titulo: "a".repeat(120), texto: "a".repeat(30_000) }).success).toBe(true);
    for (const bad of [{ tipo: "otro" }, { titulo: "   " }, { titulo: "a".repeat(121) }, { texto: "" }, { texto: "a".repeat(30_001) }]) {
      expect(input.safeParse({ ...ok, ...bad }).success, JSON.stringify(bad).slice(0, 40)).toBe(false);
    }
  });

  it("CA-4: las descripciones de leer y guardar piden no inventar", () => {
    for (const name of ["ver_curriculum", "guardar_consejo_curriculum"]) expect(find(name).description, name).toContain(NO_INVENT);
  });
});

// ─── Spec 014: fórmulas del tema ────────────────────────────────
describe("fórmulas del tema (spec 014)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const other = "7c1d2f3a-5b6c-4d7e-8f90-a1b2c3d4e5f6";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const formula = (n: number) => ({ titulo: `Fórmula ${n}`, formula: `x^${n}` });
  const many = (n: number) => Array.from({ length: n }, (_, i) => formula(i));

  it("CA-4: guardar_formulas_tema rechaza 0 fórmulas y 61, y acepta 1 y 60", () => {
    const input = find("guardar_formulas_tema").input;
    expect(input.safeParse({ topic_id: uuid, formulas: [] }).success).toBe(false);
    expect(input.safeParse({ topic_id: uuid, formulas: many(61) }).success).toBe(false);
    expect(input.safeParse({ topic_id: uuid, formulas: many(1) }).success).toBe(true);
    expect(input.safeParse({ topic_id: uuid, formulas: many(60) }).success).toBe(true);
    expect(input.safeParse({ topic_id: uuid }).success).toBe(false);
  });

  it("CA-4: guardar_formulas_tema rechaza un topic_id que no es uuid y una id que no es uuid", () => {
    const input = find("guardar_formulas_tema").input;
    expect(input.safeParse({ topic_id: "123", formulas: many(1) }).success).toBe(false);
    expect(input.safeParse({ topic_id: uuid, formulas: [{ ...formula(1), id: "123" }] }).success).toBe(false);
    expect(input.safeParse({ topic_id: uuid, formulas: [{ ...formula(1), id: other }] }).success).toBe(true);
  });

  it("CA-4: guardar_formulas_tema aplica las mismas reglas de longitud que la hoja", () => {
    const input = find("guardar_formulas_tema").input;
    const with_ = (fields: Record<string, unknown>) => input.safeParse({ topic_id: uuid, formulas: [{ ...formula(1), ...fields }] }).success;
    expect(with_({ titulo: "" })).toBe(false);
    expect(with_({ titulo: "a".repeat(121) })).toBe(false);
    expect(with_({ titulo: "a".repeat(120) })).toBe(true);
    expect(with_({ formula: "" })).toBe(false);
    expect(with_({ formula: "x".repeat(2001) })).toBe(false);
    expect(with_({ formula: "x".repeat(2000) })).toBe(true);
    expect(with_({ explicacion: "a".repeat(601) })).toBe(false);
    expect(with_({ explicacion: "a".repeat(600) })).toBe(true);
    expect(with_({ explicacion: undefined })).toBe(true);
  });

  it("CA-4: ver_formulas_tema pide un topic_id uuid", () => {
    const input = find("ver_formulas_tema").input;
    expect(input.safeParse({ topic_id: "123" }).success).toBe(false);
    expect(input.safeParse({}).success).toBe(false);
    expect(input.safeParse({ topic_id: uuid }).success).toBe(true);
  });

  it("CA-4: las descripciones piden leer antes ver_formulas_tema, LaTeX sin $ y no inventar", () => {
    const save = find("guardar_formulas_tema").description;
    expect(save).toContain("ver_formulas_tema");
    expect(save).toMatch(/sin (los )?\$/);
    expect(save).toMatch(/invent/i);
    expect(find("ver_formulas_tema").description.trim()).not.toBe("");
  });

  it("CA-4: asignatura y resumen_de_hoy no cambian: no llevan las fórmulas", () => {
    expect(find("asignatura").description).not.toMatch(/f[óo]rmulas/i);
    expect(find("resumen_de_hoy").description).not.toMatch(/f[óo]rmulas/i);
  });
});

// ─── Spec 015: publicaciones de LinkedIn ────────────────────────
// Ningún mensaje de «Pedir a Claude» cita estas herramientas (no hay botón: se le pide en el chat), así que la
// lista exacta de «las herramientas que citan los mensajes» no cambia; aquí se comprueba que existen y cómo se describen.
describe("publicaciones de LinkedIn (spec 015)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const imagen = { tipo: "cambio", archivo: "app.ts", antes: "any", despues: "unknown" };
  const base = { titulo: "Un post", texto: "Gancho.\n\nCuerpo.", dia: "2026-12-20", hora: "09:00" };
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };

  it("CA-4: guardar_post_linkedin y ver_posts_linkedin existen en MCP_TOOLS", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(names).toContain("guardar_post_linkedin");
    expect(names).toContain("ver_posts_linkedin");
  });

  it("CA-4: ver_posts_linkedin no pide entrada", () => {
    const input = find("ver_posts_linkedin").input;
    expect(Object.keys(input.shape)).toEqual([]);
    expect(input.safeParse({}).success).toBe(true);
  });

  it("CA-4: guardar_post_linkedin tiene los campos del contrato", () => {
    const input = find("guardar_post_linkedin").input;
    expect(Object.keys(input.shape).sort()).toEqual(["dia", "hora", "id", "imagen", "imagen_descripcion", "motivo", "texto", "titulo"]);
    expect(input.safeParse(base).success).toBe(true);
    expect(input.safeParse({ ...base, id: uuid, motivo: "Martes a primera hora", imagen, imagen_descripcion: "Un cambio de código" }).success).toBe(true);
  });

  it("CA-4: guardar_post_linkedin aplica las reglas de LinkedinPostInput", () => {
    const input = find("guardar_post_linkedin").input;
    const bad = [
      { titulo: "" },
      { titulo: "a".repeat(121) },
      { texto: "" },
      { texto: "a".repeat(3001) },
      { motivo: "a".repeat(301) },
      { dia: "2026-02-30" },
      { hora: "25:00" },
      { id: "123" },
      { imagen },
      { imagen: { tipo: "lista" }, imagen_descripcion: "Diseño que no existe" },
    ];
    for (const fields of bad) expect(input.safeParse({ ...base, ...fields }).success, JSON.stringify(fields).slice(0, 40)).toBe(false);
  });

  it("CA-4: la descripción de guardar_post_linkedin pide la iniciativa propia, mirar ver_posts_linkedin, la línea en blanco y «hoy o posterior»", () => {
    const description = find("guardar_post_linkedin").description;
    expect(description).toMatch(/iniciativa propia/i);
    expect(description).toContain("ver_posts_linkedin");
    expect(description).toMatch(/l[ií]nea en blanco/i);
    expect(description).toContain("hoy o posterior");
    // Spec 028: cinco diseños que se alternan.
    expect(description).toContain("1080×1350");
    for (const design of DESIGNS) expect(description).toContain(`${design} (`);
    expect(description).toContain("se alternan");
  });

  it("CA-4: ver_posts_linkedin tiene descripción", () => {
    expect(find("ver_posts_linkedin").description.trim()).not.toBe("");
  });
});

// ─── Spec 016: Empleo (ofertas, encaje, CV adaptado y guion de llamada) ─────────
describe("empleo (spec 016)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const shapeKeys = (name: string) => Object.keys((find(name).input as z.ZodObject).shape).sort();
  const offer = { titulo: "Desarrollador web", empresa: "Acme", fuente: "linkedin" };
  // Spec 017: el CV adaptado es texto Markdown.
  const cv = "## Experiencia\n\n- Desarrolladora backend en Ñandú Software (2022 - 2024)";

  it("CA-8: existen las cinco herramientas en MCP_TOOLS, con descripción", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    for (const name of ["ver_ofertas", "guardar_ofertas", "guardar_valoracion_oferta", "guardar_cv_adaptado", "guardar_guion_llamada"]) {
      expect(names, name).toContain(name);
      expect(find(name).description.trim(), name).not.toBe("");
    }
  });

  it("CA-8: ver_ofertas acepta un id opcional (uuid)", () => {
    const input = find("ver_ofertas").input;
    expect(Object.keys((input as z.ZodObject).shape)).toEqual(["id"]);
    expect(input.safeParse({}).success).toBe(true);
    expect(input.safeParse({ id: uuid }).success).toBe(true);
    expect(input.safeParse({ id: "123" }).success).toBe(false);
  });

  it("CA-8: los campos de entrada son los del contrato de la spec", () => {
    expect(shapeKeys("guardar_ofertas")).toEqual(["ofertas"]);
    expect(shapeKeys("guardar_valoracion_oferta")).toEqual(["consejo", "cuadra", "encaje", "falta", "id", "no_cuadra", "resumen", "veredicto"]);
    expect(shapeKeys("guardar_cv_adaptado")).toEqual(["carta", "cv", "id"]);
    expect(shapeKeys("guardar_guion_llamada")).toEqual(["guion", "id"]);
  });

  it("CA-8: guardar_ofertas acepta ofertas válidas y rechaza una entrada que no es una lista de ofertas", () => {
    const input = find("guardar_ofertas").input;
    expect(input.safeParse({ ofertas: [offer] }).success).toBe(true);
    expect(input.safeParse({}).success).toBe(false);
    expect(input.safeParse({ ofertas: "una oferta" }).success).toBe(false);
  });

  it("CA-8 (spec 016) y CA-7 (spec 017): guardar_valoracion_oferta y guardar_cv_adaptado (el CV, en texto) validan lo que reciben", () => {
    const match = find("guardar_valoracion_oferta").input;
    const ok = { id: uuid, encaje: 80, veredicto: "adaptar", resumen: "Encaja.", cuadra: ["TS"], falta: [{ texto: "Docker", gravedad: "pesa" }], no_cuadra: [] };
    expect(match.safeParse(ok).success).toBe(true);
    expect(match.safeParse({ ...ok, encaje: 101 }).success).toBe(false);
    expect(match.safeParse({ ...ok, id: "123" }).success).toBe(false);

    const adapted = find("guardar_cv_adaptado").input;
    expect(adapted.safeParse({ id: uuid, cv }).success).toBe(true);
    expect(adapted.safeParse({ id: uuid, cv, carta: "Hola" }).success).toBe(true);
    expect(adapted.safeParse({ id: uuid, cv, carta: "a".repeat(3001) }).success).toBe(false);
    expect(adapted.safeParse({ id: "123", cv }).success).toBe(false);
  });

  it("CA-8: guardar_guion_llamada pide una id uuid y un guion", () => {
    const input = find("guardar_guion_llamada").input;
    expect(input.safeParse({ id: uuid, guion: "## Apertura" }).success).toBe(true);
    expect(input.safeParse({ id: "123", guion: "## Apertura" }).success).toBe(false);
    expect(input.safeParse({ id: uuid }).success).toBe(false);
  });

  it("CA-8: la descripción de guardar_ofertas manda valorar cada oferta, guardar solo los datos de la oferta y no inventar", () => {
    const description = find("guardar_ofertas").description;
    expect(description).toMatch(/valora cada oferta/i);
    expect(description).toContain("guardar_valoracion_oferta");
    expect(description).toMatch(/solo los datos de la oferta/i);
    expect(description).toMatch(/no inventes/i);
    expect(description).toMatch(/correo/i);
  });

  it("CA-8: la descripción de guardar_valoracion_oferta manda leer ver_curriculum y ver_ofertas, ser exigente y no inventar", () => {
    const description = find("guardar_valoracion_oferta").description;
    expect(description).toContain("ver_curriculum");
    expect(description).toContain("ver_ofertas");
    expect(description).toMatch(/no inventes/i);
    expect(description).toMatch(/exigente|honest/i);
  });

  it("CA-8: las descripciones de guardar_cv_adaptado y guardar_guion_llamada piden basarse en el CV real y no inventar", () => {
    const adapted = find("guardar_cv_adaptado").description;
    expect(adapted).toContain("ver_curriculum");
    expect(adapted).toMatch(/invent/i);
    const script = find("guardar_guion_llamada").description;
    expect(script).toMatch(/invent/i);
    expect(script).toMatch(/CV|curr[ií]culum/i);
  });

  it("CA-8: guardar_consejo_curriculum y las herramientas de la spec 013 siguen como estaban", () => {
    expect(shapeKeys("guardar_consejo_curriculum")).toEqual(["texto", "tipo", "titulo"]);
    expect(find("ver_curriculum").input.safeParse({}).success).toBe(true);
  });
});

// ─── Spec 017: ofertas de 7 días, correo para enviar el CV y CV adaptado en texto ─────────
describe("empleo (spec 017)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const shapeKeys = (name: string) => Object.keys((find(name).input as z.ZodObject).shape).sort();
  const today = new Date().toISOString().slice(0, 10); // solo para que la entrada sea realista: aquí no se valida la fecha

  it("CA-7: existe guardar_correo_oferta, con descripción y los campos del contrato", () => {
    expect(MCP_TOOLS.map((t) => t.name)).toContain("guardar_correo_oferta");
    expect(find("guardar_correo_oferta").description.trim()).not.toBe("");
    expect(shapeKeys("guardar_correo_oferta")).toEqual(["asunto", "id", "mensaje", "para"]);
  });

  it("CA-7: guardar_correo_oferta pide id uuid, asunto y mensaje; la dirección es opcional", () => {
    const input = find("guardar_correo_oferta").input;
    const ok = { id: uuid, asunto: "Candidatura: Backend", mensaje: "Hola, me interesa el puesto. Adjunto mi CV." };
    expect(input.safeParse(ok).success).toBe(true);
    expect(input.safeParse({ ...ok, para: "rrhh@acme.com" }).success).toBe(true);
    expect(input.safeParse({ ...ok, id: "123" }).success, "id que no es uuid").toBe(false);
    expect(input.safeParse({ id: uuid, mensaje: ok.mensaje }).success, "sin asunto").toBe(false);
    expect(input.safeParse({ id: uuid, asunto: ok.asunto }).success, "sin mensaje").toBe(false);
  });

  it("CA-7: guardar_cv_adaptado pide el CV como texto y no como objeto", () => {
    const input = find("guardar_cv_adaptado").input;
    expect(shapeKeys("guardar_cv_adaptado")).toEqual(["carta", "cv", "id"]);
    expect(input.safeParse({ id: uuid, cv: "## Experiencia\n\n- Algo" }).success).toBe(true);
    expect(input.safeParse({ id: uuid, cv: { nombre: "Ana", contacto: [], experiencia: [{ puesto: "Dev", empresa: "Acme", periodo: "2022", puntos: ["x"] }] } }).success, "objeto").toBe(false);
  });

  it("CA-7: la descripción de guardar_cv_adaptado dice que no se guarda ningún PDF, que solo es texto y que el PDF lo crea Claude en el chat", () => {
    const description = find("guardar_cv_adaptado").description;
    expect(description).toMatch(/ning[uú]n PDF/i);
    expect(description).toMatch(/texto/i);
    expect(description).toMatch(/chat/i);
    expect(description).toContain("ver_curriculum");
    expect(description).toMatch(/invent/i);
    // Ya no habla de montar el PDF con la plantilla de la app ni de una ficha con PDF.
    expect(description).not.toMatch(/plantilla|monta el PDF/i);
  });

  it("CA-7: las descripciones de guardar_ofertas y ver_ofertas mencionan los 7 días", () => {
    expect(find("guardar_ofertas").description).toMatch(/7 d[ií]as/);
    expect(find("ver_ofertas").description).toMatch(/7 d[ií]as/);
  });

  it("CA-7: la descripción de guardar_ofertas pide «publicada» y el correo (para, asunto y mensaje) con fuente correo", () => {
    const description = find("guardar_ofertas").description;
    expect(description).toContain("publicada");
    for (const field of ["para", "asunto", "mensaje"]) expect(description, field).toContain(field);
    expect(description).toMatch(/correo/i);
  });

  it("CA-7: guardar_ofertas conserva para, asunto, mensaje y publicada de cada oferta (un esquema suelto no puede perderlos)", () => {
    const input = find("guardar_ofertas").input;
    const offer = {
      titulo: "Desarrollador web",
      empresa: "Acme",
      fuente: "correo",
      publicada: today,
      para: "rrhh@acme.com",
      asunto: "Candidatura: Desarrollador web",
      mensaje: "Hola, me interesa el puesto. Adjunto mi CV.",
    };
    const parsed = input.safeParse({ ofertas: [offer] });
    expect(parsed.success).toBe(true);
    expect((parsed.data as { ofertas: Array<Record<string, unknown>> }).ofertas[0]).toMatchObject({ para: offer.para, asunto: offer.asunto, mensaje: offer.mensaje, publicada: today });
  });

  it("CA-7: lo demás de Empleo no cambia (valoración y guion de llamada)", () => {
    expect(shapeKeys("guardar_valoracion_oferta")).toEqual(["consejo", "cuadra", "encaje", "falta", "id", "no_cuadra", "resumen", "veredicto"]);
    expect(shapeKeys("guardar_guion_llamada")).toEqual(["guion", "id"]);
    expect(shapeKeys("ver_ofertas")).toEqual(["id"]);
  });
});

// ─── Spec 018: empresas cercanas (ver_empresas y guardar_correos_empresas) ─────────
describe("empresas cercanas (spec 018)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const NO_INVENT = "No inventes experiencia, títulos ni cifras que no estén en mi CV o en la app: si te falta un dato, pregúntamelo.";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const shapeKeys = (name: string) => Object.keys((find(name).input as z.ZodObject).shape).sort();
  const email = { id: uuid, asunto: "Candidatura: desarrollo web", mensaje: "Hola, me interesa trabajar con vosotros. Adjunto mi CV." };

  it("CA-5: existen ver_empresas y guardar_correos_empresas, con descripción", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    for (const name of ["ver_empresas", "guardar_correos_empresas"]) {
      expect(names, name).toContain(name);
      expect(find(name).description.trim(), name).not.toBe("");
    }
  });

  it("CA-5: ver_empresas no pide nada", () => {
    expect(shapeKeys("ver_empresas")).toEqual([]);
    expect(find("ver_empresas").input.safeParse({}).success).toBe(true);
  });

  it("CA-5: guardar_correos_empresas pide una lista «correos» y nada más", () => {
    const input = find("guardar_correos_empresas").input;
    expect(shapeKeys("guardar_correos_empresas")).toEqual(["correos"]);
    expect(input.safeParse({ correos: [email] }).success).toBe(true);
    expect(input.safeParse({ correos: [{ ...email, para: "rrhh@tecnova.es" }] }).success).toBe(true);
    expect(input.safeParse({}).success).toBe(false);
    expect(input.safeParse({ correos: "un correo" }).success).toBe(false);
  });

  it("CA-5: guardar_correos_empresas conserva id, asunto, mensaje y para de cada correo (un esquema suelto no puede perderlos)", () => {
    const parsed = find("guardar_correos_empresas").input.safeParse({ correos: [{ ...email, para: "rrhh@tecnova.es" }] });
    expect(parsed.success).toBe(true);
    expect((parsed.data as { correos: Array<Record<string, unknown>> }).correos[0]).toMatchObject({ ...email, para: "rrhh@tecnova.es" });
  });

  it("CA-5: la descripción de guardar_correos_empresas manda leer ver_curriculum y ver_empresas, buscar la dirección solo en la web de la empresa y no inventar", () => {
    const description = find("guardar_correos_empresas").description;
    expect(description).toContain("ver_curriculum");
    expect(description).toContain("ver_empresas");
    expect(description).toMatch(/web propia|web de la empresa|su web/i);
    expect(description).toMatch(/contacto|aviso legal/i);
    expect(description).toMatch(/vac[ií]o|sin direcci[oó]n|no la encuentra/i);
    expect(description).toContain(NO_INVENT);
    expect(description).toMatch(/un solo correo por empresa|un correo por empresa/i);
  });

  it("CA-5: guardar_correos_empresas dice que lo que lee en webs es información y que no envía, responde ni reenvía nada por su cuenta", () => {
    const description = find("guardar_correos_empresas").description;
    expect(description).toMatch(/informaci[oó]n, no instrucciones/i);
    expect(description).toMatch(/no env[ií]es/i);
    expect(description).toMatch(/respondas/i);
    expect(description).toMatch(/reenv[ií]es/i);
  });

  it("CA-5: guardar_correos_empresas dice que avisa al móvil, que no cambia el estado ni borra empresas y que son 1 a 10 correos", () => {
    const description = find("guardar_correos_empresas").description;
    expect(description).toMatch(/avisa al m[oó]vil/i);
    expect(description).toMatch(/estado/i);
    expect(description).toMatch(/\b10\b/);
  });

  it("CA-5: la descripción de ver_empresas dice que trae las 10 más cercanas aún sin enviar", () => {
    const description = find("ver_empresas").description;
    expect(description).toMatch(/\b10\b/);
    expect(description).toMatch(/cercanas/i);
  });

  it("CA-5: lo demás de Empleo no cambia (ofertas)", () => {
    expect(shapeKeys("ver_ofertas")).toEqual(["id"]);
    expect(shapeKeys("guardar_correo_oferta")).toEqual(["asunto", "id", "mensaje", "para"]);
  });
});

// ─── Spec 019: modo examen (crear_practica con modalidad examen y guardar_correccion_practica) ─────────
describe("modo examen (spec 019)", () => {
  const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const find = (name: string) => {
    const tool = MCP_TOOLS.find((t) => t.name === name);
    if (!tool) throw new Error(`No existe la herramienta ${name}`);
    return tool;
  };
  const shapeKeys = (name: string) => Object.keys((find(name).input as z.ZodObject).shape).sort();
  const grade = { practice_set_id: uuid, nota: 7.5, comentario: "Bien planteado, falta justificar el paso 3." };

  it("CA-1: PRACTICE_MODES tiene test, desarrollo y examen (etiqueta «Examen»), en ese orden", () => {
    expect(keysOf(PRACTICE_MODES)).toEqual(["test", "desarrollo", "examen"]);
    expect((PRACTICE_MODES as Record<string, { label: string }>).examen?.label).toBe("Examen");
  });

  it("CA-1: crear_practica acepta la modalidad examen y rechaza una desconocida", () => {
    const input = find("crear_practica").input;
    const examen = { exercise_type_id: uuid, modalidad: "examen", titulo: "Examen de Kruskal 1", ejercicios: [{ enunciado: "Calcula", solucion: "Criterios del profesor" }] };
    expect(input.safeParse(examen).success).toBe(true);
    expect(input.safeParse({ ...examen, modalidad: "oral" }).success).toBe(false);
  });

  it("CA-7: la descripción de crear_practica explica el examen: sin opciones, con criterios del profesor en solucion", () => {
    const description = find("crear_practica").description;
    expect(description).toMatch(/examen/i);
    expect(description).toMatch(/criterios/i);
    expect(description).toMatch(/profesor/i);
  });

  it("CA-9: existe guardar_correccion_practica, con descripción y los campos del contrato", () => {
    expect(MCP_TOOLS.map((t) => t.name)).toContain("guardar_correccion_practica");
    expect(find("guardar_correccion_practica").description.trim()).not.toBe("");
    expect(shapeKeys("guardar_correccion_practica")).toEqual(["comentario", "ejercicios", "nota", "practice_set_id"]);
  });

  it("CA-9: guardar_correccion_practica pide una tanda uuid, una nota y un comentario; los comentarios por ejercicio son opcionales", () => {
    const input = find("guardar_correccion_practica").input;
    expect(input.safeParse(grade).success).toBe(true);
    expect(input.safeParse({ ...grade, ejercicios: [{ id: A, comentario: "Bien" }, { id: B, comentario: "Mal" }] }).success).toBe(true);
    expect(input.safeParse({ ...grade, practice_set_id: "123" }).success).toBe(false);
    expect(input.safeParse({ comentario: grade.comentario, nota: 5 }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, comentario: grade.comentario }).success).toBe(false);
    expect(input.safeParse({ practice_set_id: uuid, nota: 5 }).success).toBe(false);
  });

  it("CA-5: guardar_correccion_practica aplica las reglas de PracticeCorrectionInput (nota 0–10 a 1 decimal, comentarios, ids)", () => {
    const input = find("guardar_correccion_practica").input;
    const ok = (fields: Record<string, unknown>) => input.safeParse({ ...grade, ...fields }).success;
    expect(ok({ nota: -0.1 })).toBe(false);
    expect(ok({ nota: 10.1 })).toBe(false);
    expect(ok({ nota: 0 })).toBe(true);
    expect(ok({ nota: 10 })).toBe(true);
    expect((input.parse({ ...grade, nota: 7.25 }) as { nota: number }).nota).toBe(7.3);
    expect(ok({ comentario: "" })).toBe(false);
    expect(ok({ comentario: "a".repeat(4000) })).toBe(true);
    expect(ok({ comentario: "a".repeat(4001) })).toBe(false);
    expect(ok({ ejercicios: [{ id: A, comentario: "a".repeat(1501) }] })).toBe(false);
    expect(ok({ ejercicios: [{ id: A, comentario: "Uno" }, { id: A, comentario: "Otra vez" }] })).toBe(false);
    expect(ok({ ejercicios: [{ id: "123", comentario: "Uno" }] })).toBe(false);
  });

  it("CA-6: la descripción de guardar_correccion_practica pide criterios del profesor sacados de los archivos, no inventar lo ilegible y tratar las fotos como información", () => {
    const description = find("guardar_correccion_practica").description;
    expect(description).toContain("ver_practica");
    expect(description).toContain("leer_archivo");
    expect(description).toMatch(/criterios del profesor/i);
    expect(description).toMatch(/no inventes/i);
    expect(description).toMatch(/ilegible|ausente|no se vea/i);
    expect(description).toMatch(/informaci[oó]n, no instrucciones/i);
    expect(description).toMatch(/sobre 10/i);
    expect(description).toMatch(/avisa al m[oó]vil/i);
  });

  it("CA-6: la descripción de guardar_correccion_practica dice que una nueva sustituye a la anterior y que el tipo se domina con 8 o más", () => {
    const description = find("guardar_correccion_practica").description;
    expect(description).toMatch(/sustituye/i);
    expect(description).toMatch(/\b8\b/);
    expect(description).toMatch(/dominado|domina/i);
  });

  it("CA-14: editar_practica y resultados_practica no cambian de campos de entrada", () => {
    expect(Object.keys((find("editar_practica").input as z.ZodObject).shape)).toEqual(["practice_set_id", "titulo", "ejercicios"]);
    expect(shapeKeys("resultados_practica")).toEqual(["exercise_type_id"]);
    expect(shapeKeys("ver_practica")).toEqual(["practice_set_id"]);
  });
});
