import { describe, expect, it } from "vitest";
import { groupBy, sum } from "./collections";
import { agoDays, formatHours, formatMoney, formatPerHour, plural, ratio } from "./format";

describe("formatos numéricos (CA-29)", () => {
  it("formatMoney: euros sin decimales, con espacio duro antes de €", () => {
    expect(formatMoney(12500)).toBe("12.500 €");
  });

  it("formatPerHour, formatHours y ratio", () => {
    expect(formatPerHour(24.5)).toBe("24,5 €/h");
    expect(formatPerHour(null)).toBe("—");
    expect(formatHours(2.5)).toBe("2,5 h");
    expect(ratio(10, 4)).toBe(2.5);
    expect(ratio(10, 0)).toBeNull();
    expect(ratio(10, -1)).toBeNull();
  });
});

describe("colecciones (CA-30)", () => {
  it("groupBy mantiene el orden dentro de cada grupo", () => {
    const groups = groupBy(
      [
        { k: "a", n: 1 },
        { k: "b", n: 2 },
        { k: "a", n: 3 },
      ],
      (x) => x.k,
    );
    expect(groups.get("a")?.map((x) => x.n)).toEqual([1, 3]);
    expect(groups.get("b")?.map((x) => x.n)).toEqual([2]);
  });

  it("sum acepta numeric de Postgres como string y null", () => {
    expect(sum([1, "2.5", null], (x) => x)).toBe(3.5);
  });
});

describe("plurales (spec 003)", () => {
  it("plural y agoDays", () => {
    expect(plural(1, "tema")).toBe("1 tema");
    expect(plural(0, "tema")).toBe("0 temas");
    expect(plural(2, "respondido")).toBe("2 respondidos");
    expect([agoDays(0), agoDays(1), agoDays(3)]).toEqual(["hoy", "ayer", "hace 3 días"]);
  });
});
