import { describe, expect, it } from "vitest";
import { IDEA_CRITERIA, type IdeaCriterion } from "@/lib/constants";
import { NEXT_COLUMN, NEXT_INVOICE_STATUS, formatScore, ideaScore, projectIncome, strongestCriteria, projectHref, scopeBase } from "./logic";

const all = (n: number) => Object.fromEntries(IDEA_CRITERIA.map((c) => [c.key, n])) as Record<IdeaCriterion, number>;

describe("nota de una idea (CA-21)", () => {
  const mixed = { ...all(1), pain: 10, market: 10, monetization: 10 };

  it("ideaScore es la media ponderada con un decimal", () => {
    expect(ideaScore(mixed)).toBe(5.8); // 98 / 17
    expect(ideaScore(all(10))).toBe(10);
    expect(ideaScore(all(1))).toBe(1);
  });

  it("formatScore usa coma y siempre un decimal", () => {
    expect(formatScore(5.8)).toBe("5,8");
    expect(formatScore(7)).toBe("7,0");
  });

  it("strongestCriteria devuelve los dos más fuertes en minúscula", () => {
    expect(strongestCriteria(mixed)).toEqual(["dolor del problema", "tamaño de mercado"]);
  });
});

describe("ingresos y ciclos (CA-22)", () => {
  it("projectIncome usa lo facturado o, si no hay, el presupuesto", () => {
    expect(projectIncome(0, 1000)).toBe(1000);
    expect(projectIncome(500, 1000)).toBe(500);
    expect(projectIncome(0, null)).toBe(0);
  });

  it("NEXT_COLUMN y NEXT_INVOICE_STATUS", () => {
    expect([NEXT_COLUMN.idea, NEXT_COLUMN.todo, NEXT_COLUMN.doing, NEXT_COLUMN.done]).toEqual(["todo", "doing", "done", null]);
    expect([NEXT_INVOICE_STATUS.emitida, NEXT_INVOICE_STATUS.cobrada, NEXT_INVOICE_STATUS.vencida]).toEqual([
      "cobrada",
      "vencida",
      "emitida",
    ]);
  });
});

describe("ámbito (spec 021)", () => {
  it("cada ficha abre en su sección", () => {
    expect(projectHref({ id: "a", scope: "personal" })).toBe("/proyectos/proyecto/a");
    expect(projectHref({ id: "b", scope: "empresa" })).toBe("/empresa/proyecto/b");
    expect(scopeBase("empresa")).toBe("/empresa");
  });
});
