import { describe, expect, it } from "vitest";
import {
  EXAM_PASS_SCORE,
  NEXT_FILE_STATUS,
  computeMastery,
  examClock,
  examPassed,
  examRatio,
  examScore,
  examTopics,
  guideMethodInfo,
  masteryBreakdownLabel,
  masteryPct,
  nextExerciseType,
  passed,
  practiceSetTitle,
  priorityScore,
  repeatedTitle,
  rescheduleOverdue,
  startAdvice,
  studyDaysNeeded,
  topicStatus,
  type MasterySignals,
} from "./logic";

describe("startAdvice (CA-13, CA-14)", () => {
  // Dos temas sin empezar: 15 h a 2 h/día = 8 días, más 2 de repaso = 10. Empezar el 10 dic.
  const exam = "2026-12-20";

  it("con margen, dice antes de qué día empezar", () => {
    const advice = startAdvice("2026-11-29", exam, [0, 0]);
    expect(advice.startsWith("Empieza antes del")).toBe(true);
    expect(advice.endsWith("· 10 días de estudio")).toBe(true);
  });

  it("el día justo, dice que empieces hoy", () => {
    expect(startAdvice("2026-12-10", exam, [0, 0])).toBe("Empieza hoy · 10 días de estudio");
  });

  it("con retraso, dice cuántos días quedan (nunca negativos)", () => {
    expect(startAdvice("2026-12-15", exam, [0, 0])).toBe("Vas con retraso: necesitas 10 días y quedan 5");
    expect(startAdvice("2026-12-21", exam, [0, 0])).toBe("Vas con retraso: necesitas 10 días y quedan 0");
  });

  it("sin temas o con todo dominado", () => {
    expect(startAdvice("2026-11-29", exam, [])).toBe("Añade los temas para calcular cuándo empezar");
    expect(startAdvice("2026-11-29", exam, [5, 5])).toBe("Lo tienes dominado: solo repasa");
  });
});

describe("dominio y prioridad (CA-15)", () => {
  it("studyDaysNeeded y masteryPct", () => {
    expect(studyDaysNeeded([4])).toBe(3);
    expect(studyDaysNeeded([5])).toBe(0);
    expect(masteryPct([])).toBe(0);
    expect(masteryPct([5, 0])).toBe(50);
  });

  it("topicStatus", () => {
    expect(topicStatus(4, false).label).toBe("Dominado");
    expect(topicStatus(2, false).label).toBe("Repasar");
    expect(topicStatus(3, true).label).toBe("Repasar");
    expect(topicStatus(0, false).label).toBe("Sin empezar");
    expect(topicStatus(0, true).label).toBe("Prioridad");
    expect(topicStatus(1, false).label).toBe("Prioridad");
  });

  it("priorityScore", () => {
    expect(priorityScore(0, 0)).toBe(5);
    expect(priorityScore(3, 4)).toBe(0.5);
  });
});

describe("rescheduleOverdue (CA-16, CA-17)", () => {
  const today = "2026-11-29";

  it("pone cada tarea en el día con menos carga antes de su examen", () => {
    const load = new Map([
      ["2026-11-29", 2],
      ["2026-12-01", 1],
    ]);
    const moves = rescheduleOverdue(
      [
        { id: "t1", subject_id: "s1" },
        { id: "t2", subject_id: "s1" },
        { id: "t3", subject_id: null },
      ],
      load,
      new Map([["s1", "2026-12-02"]]),
      today,
    );
    expect(moves).toEqual([
      { id: "t1", day: "2026-11-30" },
      { id: "t2", day: "2026-11-30" },
      { id: "t3", day: "2026-12-02" },
    ]);
    expect(load.get("2026-11-30")).toBe(2);
    expect(load.get("2026-12-02")).toBe(1);
  });

  it("con el examen ya pasado, la deja hoy", () => {
    const moves = rescheduleOverdue([{ id: "t", subject_id: "s" }], new Map(), new Map([["s", "2026-11-20"]]), today);
    expect(moves).toEqual([{ id: "t", day: today }]);
  });

  it("en un empate elige el día más temprano", () => {
    const load = new Map([["2026-11-29", 1]]);
    expect(rescheduleOverdue([{ id: "t", subject_id: null }], load, new Map(), today)).toEqual([
      { id: "t", day: "2026-11-30" },
    ]);
  });

  it("sin asignatura, nunca la pone más allá de hoy + 6", () => {
    const load = new Map<string, number>();
    for (let d = 29; d <= 30; d++) load.set(`2026-11-${d}`, 5);
    for (let d = 1; d <= 5; d++) load.set(`2026-12-0${d}`, 5);
    load.set("2026-12-06", 0);
    const [move] = rescheduleOverdue([{ id: "t", subject_id: null }], load, new Map(), today);
    expect(move.day <= "2026-12-05").toBe(true);
  });
});

describe("práctica (CA-18, CA-19, CA-20)", () => {
  it("passed", () => {
    expect(passed(4, 5)).toBe(true);
    expect(passed(3, 5)).toBe(false);
    expect(passed(0, 0)).toBe(false);
  });

  it("nextExerciseType sigue el orden, da la vuelta y salta los dominados", () => {
    const types = [
      { id: "a", status: "dominado" as const },
      { id: "b", status: "practicando" as const },
      { id: "c", status: "dominado" as const },
      { id: "d", status: "pendiente" as const },
    ];
    expect(nextExerciseType(types, "b")?.id).toBe("d");
    expect(nextExerciseType(types, "d")?.id).toBe("b");
    const rest = [
      { id: "a", status: "dominado" as const },
      { id: "b", status: "practicando" as const },
      { id: "c", status: "dominado" as const },
    ];
    expect(nextExerciseType(rest, "b")).toBeNull();
  });

  it("NEXT_FILE_STATUS da la vuelta", () => {
    expect(NEXT_FILE_STATUS.pendiente).toBe("en_curso");
    expect(NEXT_FILE_STATUS.en_curso).toBe("hecho");
    expect(NEXT_FILE_STATUS.hecho).toBe("pendiente");
  });
});

// ─── Spec 010: dominio automático y temas de cada examen ────────────

describe("computeMastery (spec 010)", () => {
  const none: MasterySignals = { types: [], contents: { done: 0, total: 0 }, files: [] };
  const type = (status: MasterySignals["types"][number]["status"], lastSet: [number, number] | null) => ({
    status,
    lastSet: lastSet && { correct: lastSet[0], total: lastSet[1] },
  });

  it("CA-1: sin ninguna señal da 0", () => {
    expect(computeMastery(none)).toEqual({ value: 0, breakdown: {} });
  });

  it("CA-1: solo con contenidos 3/5 da 3", () => {
    expect(computeMastery({ ...none, contents: { done: 3, total: 5 } })).toEqual({
      value: 3,
      breakdown: { contents: { done: 3, total: 5 } },
    });
  });

  it("CA-1: 4 tipos (2 dominados) con últimas tandas 100 %, 90 %, 50 % y ninguna, y 1 boletín hecho de 2, da 3", () => {
    // round(5 × (0,5·3 + 0,6·3 + 0,5·2) / 8) = round(2,6875) = 3. Sin contenidos: no cuentan.
    const result = computeMastery({
      types: [type("dominado", [10, 10]), type("dominado", [9, 10]), type("practicando", [5, 10]), type("pendiente", null)],
      contents: { done: 0, total: 0 },
      files: ["hecho", "pendiente"],
    });
    expect(result.value).toBe(3);
    expect(result.breakdown).toEqual({
      types: { dominated: 2, total: 4 },
      sets: expect.closeTo(0.6, 5),
      files: { done: 1, inProgress: 0, total: 2 },
    });
    expect(result.breakdown).not.toHaveProperty("contents");
  });

  it("CA-1: un boletín en curso cuenta la mitad", () => {
    // (1 + ½) / 2 = 0,75 → round(3,75) = 4
    expect(computeMastery({ ...none, files: ["hecho", "en_curso"] })).toEqual({
      value: 4,
      breakdown: { files: { done: 1, inProgress: 1, total: 2 } },
    });
  });

  it("CA-1: una tanda terminada sin ejercicios (total 0) vale 0", () => {
    // tipos 2/2 → 1·3; tandas (0 + 1) / 2 = 0,5 → 0,5·3; round(5 × 4,5 / 6) = round(3,75) = 4
    const result = computeMastery({ ...none, types: [type("dominado", [0, 0]), type("dominado", [10, 10])] });
    expect(result.value).toBe(4);
    expect(result.breakdown.sets).toBeCloseTo(0.5, 5);
  });

  it("CA-2: sin boletines ni contenidos y con todos sus tipos dominados al 100 % da 5 (lo que falta no resta)", () => {
    const result = computeMastery({ ...none, types: [type("dominado", [10, 10]), type("dominado", [8, 8])] });
    expect(result.value).toBe(5);
    expect(result.breakdown).toEqual({ types: { dominated: 2, total: 2 }, sets: 1 });
  });
});

describe("masteryBreakdownLabel (apoyo de CA-6)", () => {
  it("CA-6: una línea con solo las señales que existen", () => {
    expect(
      masteryBreakdownLabel({
        types: { dominated: 2, total: 4 },
        sets: 0.65,
        contents: { done: 3, total: 5 },
        files: { done: 1, inProgress: 0, total: 2 },
      }),
    ).toBe("2/4 tipos · tandas 65 % · 3/5 contenidos · 1/2 boletines");
    expect(masteryBreakdownLabel({ contents: { done: 3, total: 5 } })).toBe("3/5 contenidos");
  });

  it("CA-6: los boletines en curso no salen en el texto (DP-P7)", () => {
    expect(masteryBreakdownLabel({ files: { done: 1, inProgress: 1, total: 2 } })).toBe("1/2 boletines");
  });
});

describe("examTopics (spec 010)", () => {
  const topic = (id: string, subject_id: string) => ({ id, subject_id, title: id.toUpperCase() });
  const topics = [topic("a", "s1"), topic("b", "s1"), topic("c", "s1"), topic("x", "s2")];
  const ids = (r: { topics: Array<{ id: string }> }) => r.topics.map((t) => t.id);

  it("CA-9: con temas marcados que existen, son esos", () => {
    const result = examTopics({ subject_id: "s1", topic_ids: ["a", "b"] }, topics);
    expect(ids(result)).toEqual(["a", "b"]);
    expect(result.all).toBe(false);
  });

  it("CA-9: un tema borrado o de otra asignatura se ignora", () => {
    const result = examTopics({ subject_id: "s1", topic_ids: ["a", "borrado", "x"] }, topics);
    expect(ids(result)).toEqual(["a"]);
    expect(result.all).toBe(false);
  });

  it("CA-9: sin ninguno marcado, todos los de la asignatura", () => {
    const result = examTopics({ subject_id: "s1", topic_ids: [] }, topics);
    expect(ids(result)).toEqual(["a", "b", "c"]);
    expect(result.all).toBe(true);
  });

  it("CA-9: si no queda ninguno válido, todos los de la asignatura", () => {
    const result = examTopics({ subject_id: "s1", topic_ids: ["borrado", "x"] }, topics);
    expect(ids(result)).toEqual(["a", "b", "c"]);
    expect(result.all).toBe(true);
  });
});

describe("rescheduleOverdue con el examen de cada tema (spec 010)", () => {
  const today = "2026-11-29";
  const parcial = "2026-11-30"; // mañana, temas 1–2
  const final = "2026-12-19"; // dentro de 20 días, todos los temas
  const busy = () =>
    new Map([
      [today, 3],
      [parcial, 3],
    ]);

  it("CA-14: una tarea atrasada del tema 3 va entre hoy y el día antes del final, no del parcial", () => {
    const [move] = rescheduleOverdue(
      [{ id: "t", subject_id: "s1", topic_id: "tema-3" }],
      busy(),
      new Map([["s1", parcial]]),
      today,
      new Map([
        ["tema-1", parcial],
        ["tema-2", parcial],
        ["tema-3", final],
        ["tema-4", final],
      ]),
    );
    expect(move.id).toBe("t");
    expect(move.day > parcial).toBe(true);
    expect(move.day < final).toBe(true);
  });

  it("CA-14: sin tema, o con un tema que no está en ningún examen, sigue el examen de su asignatura", () => {
    const moves = rescheduleOverdue(
      [
        { id: "sin-tema", subject_id: "s1", topic_id: null },
        { id: "otro-tema", subject_id: "s1", topic_id: "tema-suelto" },
      ],
      busy(),
      new Map([["s1", parcial]]),
      today,
      new Map([["tema-3", final]]),
    );
    // El parcial es mañana: el último día posible es hoy.
    expect(moves).toEqual([
      { id: "sin-tema", day: today },
      { id: "otro-tema", day: today },
    ]);
  });
});

// ─── Spec 012: título de la tanda y método de la guía ──────────────

describe("practiceSetTitle (CA-9)", () => {
  it("CA-9: usa el título de la tanda, recortado", () => {
    expect(practiceSetTitle({ title: "Test de Kruskal 1" }, 3)).toBe("Test de Kruskal 1");
    expect(practiceSetTitle({ title: "  Test de Kruskal 1  " }, 3)).toBe("Test de Kruskal 1");
  });

  it("CA-9: sin título (o con solo espacios), «Tanda N»", () => {
    expect(practiceSetTitle({ title: null }, 3)).toBe("Tanda 3");
    expect(practiceSetTitle({ title: "  " }, 1)).toBe("Tanda 1");
    expect(practiceSetTitle({ title: "" }, 2)).toBe("Tanda 2");
  });
});

describe("repeatedTitle (fix repetir-tanda, criterio 3)", () => {
  const SUFFIX = " · otra vez";

  it("criterio 3: «<título> · otra vez», con el título recortado", () => {
    expect(repeatedTitle("Test de Kruskal 1", 3)).toBe("Test de Kruskal 1 · otra vez");
    expect(repeatedTitle("  Test de Kruskal 1  ", 3)).toBe("Test de Kruskal 1 · otra vez");
  });

  it("criterio 3: sin título (nulo, vacío o en blanco), «Tanda N · otra vez»", () => {
    expect(repeatedTitle(null, 3)).toBe("Tanda 3 · otra vez");
    expect(repeatedTitle("", 1)).toBe("Tanda 1 · otra vez");
    expect(repeatedTitle("   ", 2)).toBe("Tanda 2 · otra vez");
  });

  it("criterio 3: repetir una repetición añade otro «· otra vez»", () => {
    expect(repeatedTitle("Test de Kruskal 1 · otra vez", 4)).toBe("Test de Kruskal 1 · otra vez · otra vez");
  });

  it("criterio 3: un título que ya llena el hueco se queda entero; uno más largo se recorta para no pasar de 120", () => {
    const fits = "a".repeat(120 - SUFFIX.length);
    expect(repeatedTitle(fits, 1)).toBe(fits + SUFFIX);

    const long = "b".repeat(200);
    const result = repeatedTitle(long, 1);
    expect(result.length).toBeLessThanOrEqual(120);
    expect(result.endsWith(SUFFIX)).toBe(true);
    expect(result.startsWith("b".repeat(50))).toBe(true);

    // Con varias palabras el total tampoco pasa de 120.
    const words = repeatedTitle("palabra ".repeat(30), 1);
    expect(words.length).toBeLessThanOrEqual(120);
    expect(words.endsWith(SUFFIX)).toBe(true);
    expect(words.startsWith("palabra")).toBe(true);
  });
});

describe("guideMethodInfo (CA-6)", () => {
  const NOTE = "No es el método de la profesora: es una forma de resolverlo que propone Claude.";

  it("CA-6: método de la profesora, con su fuente", () => {
    expect(guideMethodInfo("profesora", "Tema 3.pdf, pág. 12")).toMatchObject({
      label: "Método de la profesora",
      note: null,
      source: "Fuente: Tema 3.pdf, pág. 12",
    });
  });

  it("CA-6: método de la profesora sin fuente (guía antigua o dato que falta), sin línea de fuente", () => {
    expect(guideMethodInfo("profesora", null)).toMatchObject({ label: "Método de la profesora", note: null, source: null });
  });

  it("CA-6: método Claude, con su aviso y sin fuente si no hay", () => {
    expect(guideMethodInfo("claude", null)).toMatchObject({ label: "Método Claude", note: NOTE, source: null });
  });

  it("CA-6: método Claude con motivo: se enseña tal cual, sin «Fuente:»", () => {
    expect(guideMethodInfo("claude", "la teoría no explica este tipo")).toMatchObject({
      label: "Método Claude",
      note: NOTE,
      source: "la teoría no explica este tipo",
    });
  });

  it("CA-6: cada método tiene su tono", () => {
    expect(guideMethodInfo("profesora", null)?.tone).toBe("study");
    expect(guideMethodInfo("claude", null)?.tone).toBe("acc");
  });

  it("CA-6: una guía sin método (o con uno desconocido) no enseña nada", () => {
    expect(guideMethodInfo(null, "x")).toBeNull();
    expect(guideMethodInfo(null, null)).toBeNull();
    expect(guideMethodInfo("otro", "x")).toBeNull();
  });
});

// ─── Spec 019: modo examen ─────────────────────────────────────────

describe("nota de un examen (spec 019, CA-3)", () => {
  it("CA-3: se aprueba con 8 o más (EXAM_PASS_SCORE = 8)", () => {
    expect(EXAM_PASS_SCORE).toBe(8);
    expect(examPassed(0)).toBe(false);
    expect(examPassed(7.9)).toBe(false);
    expect(examPassed(8)).toBe(true);
    expect(examPassed(10)).toBe(true);
  });

  it("CA-3: un examen sin nota no aprueba", () => {
    expect(examPassed(null)).toBe(false);
  });

  it("CA-3: un examen sin nota no tiene ratio; con nota, la nota entre 10", () => {
    expect(examRatio(null)).toBeNull();
    expect(examRatio(0)).toBe(0);
    expect(examRatio(7.5)).toBeCloseTo(0.75, 10);
    expect(examRatio(9)).toBeCloseTo(0.9, 10);
    expect(examRatio(10)).toBe(1);
  });

  it("CA-3: examScore redondea a 1 decimal y conserva los extremos", () => {
    expect(examScore(0)).toBe(0);
    expect(examScore(10)).toBe(10);
    expect(examScore(7.9)).toBe(7.9);
    expect(examScore(7.25)).toBe(7.3);
    expect(examScore(8.34)).toBe(8.3);
    expect(examScore(7.96)).toBe(8);
  });

  it("CA-3: examScore da null si no hay nota o está fuera de 0–10", () => {
    expect(examScore(null)).toBeNull();
    expect(examScore(undefined)).toBeNull();
    expect(examScore(-0.1)).toBeNull();
    expect(examScore(10.1)).toBeNull();
    expect(examScore(11)).toBeNull();
    expect(examScore(Number.NaN)).toBeNull();
  });
});

describe("examClock (spec 019, CA-4)", () => {
  const START = 1_800_000_000_000;
  const SECOND = 1000;
  const MINUTE = 60 * SECOND;

  it("CA-4: sin cronómetro (0 minutos) no hay reloj", () => {
    expect(examClock(START, 0, START)).toBeNull();
    expect(examClock(START, 0, START + 5 * MINUTE)).toBeNull();
  });

  it("CA-4: a los 10 s de un examen de 60 min quedan 59:50", () => {
    expect(examClock(START, 60, START + 10 * SECOND)).toEqual({ restanteMs: 59 * MINUTE + 50 * SECOND, texto: "59:50", acabado: false });
  });

  it("CA-4: a mitad de un examen de 60 min quedan 30:00", () => {
    expect(examClock(START, 60, START + 30 * MINUTE)).toEqual({ restanteMs: 30 * MINUTE, texto: "30:00", acabado: false });
  });

  it("CA-4: a partir de la hora el texto es h:mm:ss", () => {
    expect(examClock(START, 90, START)).toMatchObject({ restanteMs: 90 * MINUTE, texto: "1:30:00", acabado: false });
    expect(examClock(START, 90, START + 10 * SECOND)).toMatchObject({ texto: "1:29:50", acabado: false });
    expect(examClock(START, 120, START)).toMatchObject({ texto: "2:00:00", acabado: false });
  });

  it("CA-4: justo antes de llegar a cero aún no ha acabado; al llegar a cero, sí, y se queda en 0:00", () => {
    expect(examClock(START, 30, START + 30 * MINUTE - 1)).toMatchObject({ restanteMs: 1, acabado: false });
    expect(examClock(START, 30, START + 30 * MINUTE)).toEqual({ restanteMs: 0, texto: "0:00", acabado: true });
  });

  it("CA-4: 5 minutos después de cero sigue en 0:00, sin valores negativos", () => {
    expect(examClock(START, 30, START + 35 * MINUTE)).toEqual({ restanteMs: 0, texto: "0:00", acabado: true });
    expect(examClock(START, 60, START + 24 * 60 * MINUTE)).toEqual({ restanteMs: 0, texto: "0:00", acabado: true });
  });
});
