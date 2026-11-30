import { describe, expect, it } from "vitest";
import {
  NEXT_FILE_STATUS,
  masteryPct,
  nextExerciseType,
  passed,
  priorityScore,
  rescheduleOverdue,
  startAdvice,
  studyDaysNeeded,
  suggestedMastery,
  topicStatus,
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

  it("suggestedMastery", () => {
    expect(suggestedMastery([])).toBeNull();
    expect(suggestedMastery(["dominado", "pendiente", "practicando"])).toBe(2);
    expect(suggestedMastery(["dominado", "pendiente"])).toBe(3);
    expect(suggestedMastery(["dominado", "dominado"])).toBe(5);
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
