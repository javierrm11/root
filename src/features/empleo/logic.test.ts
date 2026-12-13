// Empleo (spec 016, CA-4): el tono del encaje, cuándo una valoración es de un CV anterior, el orden de la lista
// (encaje descendente, sin valorar al final) y cuántos puntos bloquean. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { blockerCount, isMatchStale, matchBand, sortOffers } from "./logic";

describe("matchBand (CA-4)", () => {
  it("CA-4: 75 y 100 dan «alto»", () => {
    expect(matchBand(75)).toBe("alto");
    expect(matchBand(100)).toBe("alto");
    expect(matchBand(90)).toBe("alto");
  });

  it("CA-4: 50 y 74 dan «medio»", () => {
    expect(matchBand(50)).toBe("medio");
    expect(matchBand(74)).toBe("medio");
    expect(matchBand(60)).toBe("medio");
  });

  it("CA-4: 49 y 0 dan «bajo»", () => {
    expect(matchBand(49)).toBe("bajo");
    expect(matchBand(0)).toBe("bajo");
    expect(matchBand(10)).toBe("bajo");
  });
});

describe("isMatchStale (CA-4)", () => {
  it("CA-4: es de un CV anterior si el CV actual se subió después de valorar", () => {
    expect(isMatchStale("2026-12-08T10:00:00Z", "2026-12-09T10:00:00Z")).toBe(true);
  });

  it("CA-4: no lo es si el CV es el mismo (las fechas coinciden) ni si se valoró con uno más nuevo", () => {
    expect(isMatchStale("2026-12-08T10:00:00Z", "2026-12-08T10:00:00Z")).toBe(false);
    expect(isMatchStale("2026-12-09T10:00:00Z", "2026-12-08T10:00:00Z")).toBe(false);
  });

  it("CA-4: compara instantes, no textos (Postgres y JavaScript escriben la zona distinto)", () => {
    // Las mismas 10:00:00 UTC escritas de dos formas: coinciden.
    expect(isMatchStale("2026-12-08T10:00:00.000Z", "2026-12-08T12:00:00+02:00")).toBe(false);
    // 11:30 en +02:00 son las 9:30 UTC: antes de las 10:00.
    expect(isMatchStale("2026-12-08T11:30:00+02:00", "2026-12-08T10:00:00.000Z")).toBe(true);
    expect(isMatchStale("2026-12-08T10:00:00.500000+00:00", "2026-12-08T10:00:00Z")).toBe(false);
  });

  it("CA-4: si ya no hay CV, es de un CV anterior", () => {
    expect(isMatchStale("2026-12-08T10:00:00Z", null)).toBe(true);
  });

  it("CA-4: valorada sin CV registrado (null) cuenta como anterior solo si ahora hay CV", () => {
    expect(isMatchStale(null, "2026-12-08T10:00:00Z")).toBe(true);
  });
});

describe("sortOffers (CA-4, orden de la lista)", () => {
  const row = (id: string, match_score: number | null, created_at: string) => ({ id, match_score, created_at });
  const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

  it("encaje descendente y las sin valorar al final", () => {
    const sorted = sortOffers([
      row("sin-valorar", null, "2026-12-13T10:00:00Z"),
      row("55", 55, "2026-12-13T10:00:00Z"),
      row("90", 90, "2026-12-13T10:00:00Z"),
      row("82", 82, "2026-12-13T10:00:00Z"),
    ]);
    expect(ids(sorted)).toEqual(["90", "82", "55", "sin-valorar"]);
  });

  it("un encaje de 0 está valorado: va antes que las sin valorar", () => {
    expect(ids(sortOffers([row("sin-valorar", null, "2026-12-13T10:00:00Z"), row("cero", 0, "2026-12-01T10:00:00Z")]))).toEqual(["cero", "sin-valorar"]);
  });

  it("a igualdad de encaje, la guardada más reciente arriba (también entre las sin valorar)", () => {
    const sorted = sortOffers([
      row("vieja-70", 70, "2026-12-01T10:00:00Z"),
      row("nueva-70", 70, "2026-12-10T10:00:00Z"),
      row("vieja-sin", null, "2026-12-02T10:00:00Z"),
      row("nueva-sin", null, "2026-12-09T10:00:00Z"),
    ]);
    expect(ids(sorted)).toEqual(["nueva-70", "vieja-70", "nueva-sin", "vieja-sin"]);
  });

  it("no modifica la lista original y devuelve todas las ofertas", () => {
    const input = [row("a", 10, "2026-12-01T10:00:00Z"), row("b", 90, "2026-12-01T10:00:00Z")];
    const copy = [...input];
    const sorted = sortOffers(input);
    expect(input).toEqual(copy);
    expect(sorted).toHaveLength(2);
    expect(sortOffers([])).toEqual([]);
  });
});

describe("blockerCount (CA-4, «Te falta algo clave»)", () => {
  it("cuenta solo los puntos que bloquean", () => {
    expect(
      blockerCount([
        { texto: "Docker", gravedad: "bloquea" },
        { texto: "AWS", gravedad: "pesa" },
        { texto: "Inglés", gravedad: "bloquea" },
        { texto: "Kubernetes", gravedad: "menor" },
      ]),
    ).toBe(2);
  });

  it("sin puntos que bloqueen, o sin puntos, da 0", () => {
    expect(blockerCount([])).toBe(0);
    expect(blockerCount([{ texto: "AWS", gravedad: "pesa" }])).toBe(0);
  });
});
