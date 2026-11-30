import { describe, expect, it } from "vitest";
import type { WorkoutSet } from "@/lib/types";
import { bestSet, estimatedMax, formatSet, repsTarget } from "./logic";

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
