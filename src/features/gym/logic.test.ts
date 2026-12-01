import { describe, expect, it } from "vitest";
import type { WorkoutSet } from "@/lib/types";
import { bestSet, estimatedMax, formatSet, normalizeReps, planForClaude, readSetRows, repsTarget, summarizePlan, type PlanSet } from "./logic";

const set = (done: boolean, weight_kg: number | string | null, reps: number | null) =>
  ({ done, weight_kg, reps }) as unknown as WorkoutSet;

describe("gym (CA-23, CA-24)", () => {
  it("estimatedMax (Epley)", () => {
    expect(estimatedMax(100, 1)).toBe(100);
    expect(estimatedMax(100, 0)).toBe(100);
    expect(estimatedMax(100, 10)).toBeCloseTo(133.33, 2);
  });

  it("repsTarget", () => {
    expect(repsTarget("6-8")).toBe(6);
    expect(repsTarget("8")).toBe(8);
    expect(repsTarget("fallo")).toBeNull();
  });

  it("formatSet", () => {
    expect(formatSet({ weight_kg: 82.5, reps: 6 } as WorkoutSet)).toBe("82,5 × 6");
    expect(formatSet({ weight_kg: null, reps: 12 } as unknown as WorkoutSet)).toBe("PC × 12");
  });

  it("bestSet elige la mejor serie hecha por 1RM estimado", () => {
    const sets = [set(true, 100, 5), set(false, 200, 5), set(true, 110, 1), set(true, null, 10), set(true, "90.5", 0)];
    const best = bestSet(sets);
    expect(best?.set).toBe(sets[0]);
    expect(best?.max).toBeCloseTo(116.67, 2);
    expect(bestSet([set(false, 100, 5), set(true, null, 5)])).toBeNull();
  });
});

describe("series personalizadas (spec 009)", () => {
  const plan = (weight_kg: number | null, reps: string, kind: PlanSet["kind"] = "normal"): PlanSet => ({ weight_kg, reps, kind });
  const sheet = (rows: Array<[string, string, string?]>) => {
    const fd = new FormData();
    for (const [weight, reps, kind] of rows) {
      fd.append("set_weight", weight);
      fd.append("set_reps", reps);
      fd.append("set_kind", kind ?? "normal");
    }
    return fd;
  };

  it("CA-1: resume el plan de un ejercicio", () => {
    expect(summarizePlan([plan(null, "8"), plan(null, "8"), plan(null, "8")])).toBe("3 × 8");
    expect(summarizePlan([plan(60, "8"), plan(60, "8"), plan(60, "8")])).toBe("3 × 8 · 60 kg");
    expect(summarizePlan([plan(60, "10"), plan(65, "8"), plan(70, "6")])).toBe("3 series · 60 × 10, 65 × 8, 70 × 6");
    expect(summarizePlan([plan(null, "10"), plan(null, "8")])).toBe("2 series · PC × 10, PC × 8");
    expect(summarizePlan([plan(40, "10", "calentamiento"), plan(60, "8")])).toBe("2 series · 40 × 10 (cal.), 60 × 8");
    expect(summarizePlan([plan(82.5, "6-8")])).toBe("1 × 6-8 · 82,5 kg");
    expect(summarizePlan([])).toBe("Sin series");
  });

  it("CA-2: normaliza las repeticiones", () => {
    expect(normalizeReps("10")).toBe("10");
    expect(normalizeReps(" 6 - 8 ")).toBe("6-8");
    expect(normalizeReps("FALLO")).toBe("fallo");
    expect(normalizeReps("")).toBe("8");
    for (const bad of ["8-6", "abc", "0", "201", "1-300", "10x"]) expect(normalizeReps(bad), bad).toBeNull();
  });

  it("CA-2: lee las series de la hoja", () => {
    const ok = readSetRows(sheet([["60,5", "10"], ["", "6-8", "calentamiento"], ["70", ""], ["50", "fallo", "raro"]]));
    expect(ok).toEqual({
      rows: [
        { weight_kg: 60.5, reps: "10", kind: "normal" },
        { weight_kg: null, reps: "6-8", kind: "calentamiento" },
        { weight_kg: 70, reps: "8", kind: "normal" },
        { weight_kg: 50, reps: "fallo", kind: "normal" },
      ],
    });
  });

  it("CA-2: avisa de lo que no vale", () => {
    expect(readSetRows(new FormData())).toEqual({ error: "Añade al menos una serie" });
    expect(readSetRows(sheet(Array.from({ length: 21 }, () => ["10", "8"])))).toEqual({ error: "Como mucho 20 series" });
    expect(readSetRows(sheet([["60", "8"], ["-5", "8"]]))).toEqual({ error: "Peso no válido en la serie 2" });
    expect(readSetRows(sheet([["abc", "8"]]))).toEqual({ error: "Peso no válido en la serie 1" });
    expect(readSetRows(sheet([["60", "8"], ["60", "8-6"]]))).toMatchObject({ error: expect.stringContaining("serie 2") });
  });

  it("CA-10: el calentamiento no cuenta para la mejor serie", () => {
    const warm = { ...set(true, 200, 5), kind: "calentamiento" } as unknown as WorkoutSet;
    const normal = { ...set(true, 100, 5), kind: "normal" } as unknown as WorkoutSet;
    expect(bestSet([warm])).toBeNull();
    expect(bestSet([warm, normal])?.set).toBe(normal);
  });

  it("CA-15: el plan para Claude lleva cada serie", () => {
    expect(planForClaude([{ ...plan(60, "10"), set_no: 1 }, { ...plan(null, "fallo", "calentamiento"), set_no: 2 }])).toEqual({
      resumen: "2 series · 60 × 10, PC × fallo (cal.)",
      series: [
        { serie: 1, kg: 60, reps: "10", tipo: "normal" },
        { serie: 2, kg: null, reps: "fallo", tipo: "calentamiento" },
      ],
    });
  });
});
