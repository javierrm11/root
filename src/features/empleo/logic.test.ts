// Empleo (spec 016, CA-4; spec 017, CA-3 y CA-4): el tono del encaje, cuándo una valoración es de un CV anterior, el orden
// de la lista (por encaje o por las más nuevas), la ventana de 7 días (fecha efectiva, visibles, etiqueta de antigüedad y
// filtro por edad) y cuántos puntos bloquean. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { ageLabel, blockerCount, filterByAge, isInWindow, isMatchStale, isVisible, matchBand, offerDay, sortOffers } from "./logic";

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

describe("sortOffers: orden «encaje» (CA-4, orden de la lista)", () => {
  const row = (id: string, match_score: number | null, created_at: string) => ({ id, match_score, created_at, posted_on: null });
  const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

  it("encaje descendente y las sin valorar al final", () => {
    const sorted = sortOffers(
      [
        row("sin-valorar", null, "2026-12-13T10:00:00Z"),
        row("55", 55, "2026-12-13T10:00:00Z"),
        row("90", 90, "2026-12-13T10:00:00Z"),
        row("82", 82, "2026-12-13T10:00:00Z"),
      ],
      "encaje",
    );
    expect(ids(sorted)).toEqual(["90", "82", "55", "sin-valorar"]);
  });

  it("un encaje de 0 está valorado: va antes que las sin valorar", () => {
    expect(ids(sortOffers([row("sin-valorar", null, "2026-12-13T10:00:00Z"), row("cero", 0, "2026-12-01T10:00:00Z")], "encaje"))).toEqual(["cero", "sin-valorar"]);
  });

  it("a igualdad de encaje, la guardada más reciente arriba (también entre las sin valorar)", () => {
    const sorted = sortOffers(
      [
        row("vieja-70", 70, "2026-12-01T10:00:00Z"),
        row("nueva-70", 70, "2026-12-10T10:00:00Z"),
        row("vieja-sin", null, "2026-12-02T10:00:00Z"),
        row("nueva-sin", null, "2026-12-09T10:00:00Z"),
      ],
      "encaje",
    );
    expect(ids(sorted)).toEqual(["nueva-70", "vieja-70", "nueva-sin", "vieja-sin"]);
  });

  it("no modifica la lista original y devuelve todas las ofertas", () => {
    const input = [row("a", 10, "2026-12-01T10:00:00Z"), row("b", 90, "2026-12-01T10:00:00Z")];
    const copy = [...input];
    const sorted = sortOffers(input, "encaje");
    expect(input).toEqual(copy);
    expect(sorted).toHaveLength(2);
    expect(sortOffers([], "encaje")).toEqual([]);
  });
});

// ─── Spec 017: la ventana de 7 días ─────────────────────────────

// Un «hoy» fijo (de invierno, UTC+1 en Madrid) para que los tests no dependan del día en que se ejecutan.
const TODAY = "2026-12-14";
const day = (offset: number) => addDays(TODAY, offset);
/** Una oferta con lo que mira la lógica de fechas; `created_at` es de «hoy» salvo que se diga otra cosa. */
const dated = (id: string, posted_on: string | null, extra: { created_at?: string; status?: string; match_score?: number | null } = {}) => ({
  id,
  posted_on,
  created_at: "2026-12-14T09:00:00Z",
  status: "nueva",
  match_score: null as number | null,
  ...extra,
});
const idsOf = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

describe("offerDay (spec 017, CA-3)", () => {
  it("CA-3: la fecha efectiva es posted_on cuando la tiene", () => {
    expect(offerDay({ posted_on: "2026-12-10", created_at: "2026-12-14T09:00:00Z" })).toBe("2026-12-10");
    expect(offerDay({ posted_on: TODAY, created_at: "2026-11-01T09:00:00Z" })).toBe(TODAY);
  });

  it("CA-3: sin posted_on es el día en que se guardó", () => {
    expect(offerDay({ posted_on: null, created_at: "2026-12-11T09:00:00Z" })).toBe("2026-12-11");
  });

  it("CA-3: el día de guardado es el de Madrid, no el de UTC (a las 23:30 UTC de invierno ya es el día siguiente)", () => {
    expect(offerDay({ posted_on: null, created_at: "2026-12-10T23:30:00Z" })).toBe("2026-12-11");
    // En verano (UTC+2): las 22:30 UTC ya son las 00:30 del día siguiente.
    expect(offerDay({ posted_on: null, created_at: "2026-07-10T22:30:00Z" })).toBe("2026-07-11");
    expect(offerDay({ posted_on: null, created_at: "2026-07-10T21:30:00Z" })).toBe("2026-07-10");
  });
});

describe("isInWindow (spec 017, CA-3)", () => {
  it("CA-3: hoy, hace 3 días y hace 7 días están dentro", () => {
    for (const back of [0, 3, 7]) expect(isInWindow(day(-back), TODAY), `hace ${back}`).toBe(true);
  });

  it("CA-3: hace 8 días (y más) está fuera", () => {
    for (const back of [8, 10, 20, 365]) expect(isInWindow(day(-back), TODAY), `hace ${back}`).toBe(false);
  });
});

describe("isVisible (spec 017, CA-3)", () => {
  it("CA-3: se ve lo que está en la ventana, con posted_on o con el día de guardado", () => {
    expect(isVisible(dated("hoy", TODAY), TODAY)).toBe(true);
    expect(isVisible(dated("hace7", day(-7)), TODAY)).toBe(true);
    expect(isVisible(dated("sin-fecha", null, { created_at: "2026-12-10T09:00:00Z" }), TODAY)).toBe(true);
  });

  it("CA-3: no se ve lo de hace más de 7 días, tenga posted_on o solo el día de guardado", () => {
    expect(isVisible(dated("hace8", day(-8)), TODAY)).toBe(false);
    expect(isVisible(dated("hace10", day(-10)), TODAY)).toBe(false);
    expect(isVisible(dated("sin-fecha", null, { created_at: "2026-12-01T09:00:00Z" }), TODAY)).toBe(false);
  });

  it("CA-3: una «aplicada» de hace 20 días se ve (se queda hasta que se borre); una «descartada» o «nueva» de hace 20, no", () => {
    expect(isVisible(dated("aplicada", day(-20), { status: "aplicada" }), TODAY)).toBe(true);
    expect(isVisible(dated("descartada", day(-20), { status: "descartada" }), TODAY)).toBe(false);
    expect(isVisible(dated("nueva", day(-20), { status: "nueva" }), TODAY)).toBe(false);
  });

  it("CA-3: una «descartada» reciente sí se ve", () => {
    expect(isVisible(dated("descartada", day(-2), { status: "descartada" }), TODAY)).toBe(true);
  });
});

describe("ageLabel (spec 017, CA-3)", () => {
  it("CA-3: «Hoy», «Ayer» y «Hace N días»", () => {
    expect(ageLabel(TODAY, TODAY)).toBe("Hoy");
    expect(ageLabel(day(-1), TODAY)).toBe("Ayer");
    expect(ageLabel(day(-2), TODAY)).toBe("Hace 2 días");
    expect(ageLabel(day(-3), TODAY)).toBe("Hace 3 días");
    expect(ageLabel(day(-7), TODAY)).toBe("Hace 7 días");
  });

  it("CA-3: las aplicadas viejas también cuentan sus días", () => {
    expect(ageLabel(day(-20), TODAY)).toBe("Hace 20 días");
  });
});

describe("filterByAge (spec 017, CA-4)", () => {
  const rows = [
    dated("hoy", TODAY),
    dated("hace1", day(-1)),
    dated("hace3", day(-3)),
    dated("hace4", day(-4)),
    dated("hace7", day(-7)),
    dated("hace10", day(-10)),
    dated("aplicada20", day(-20), { status: "aplicada" }),
    dated("sin-fecha-hoy", null),
    dated("sin-fecha-vieja", null, { created_at: "2026-12-01T09:00:00Z" }),
  ];

  it("CA-4: «hoy» deja solo las de hoy (también las que usan el día de guardado)", () => {
    expect(idsOf(filterByAge(rows, "hoy", TODAY)).sort()).toEqual(["hoy", "sin-fecha-hoy"]);
  });

  it("CA-4: «3» deja las de 3 días o menos, sin la aplicada vieja", () => {
    expect(idsOf(filterByAge(rows, "3", TODAY)).sort()).toEqual(["hace1", "hace3", "hoy", "sin-fecha-hoy"]);
  });

  it("CA-4: «7» deja las de la ventana y, además, la aplicada vieja", () => {
    expect(idsOf(filterByAge(rows, "7", TODAY)).sort()).toEqual(["aplicada20", "hace1", "hace3", "hace4", "hace7", "hoy", "sin-fecha-hoy"]);
  });

  it("CA-4: una «aplicada» de hoy sí sale en «hoy» y en «3»", () => {
    const applied = dated("aplicada-hoy", TODAY, { status: "aplicada" });
    expect(idsOf(filterByAge([applied], "hoy", TODAY))).toEqual(["aplicada-hoy"]);
    expect(idsOf(filterByAge([applied], "3", TODAY))).toEqual(["aplicada-hoy"]);
  });

  it("CA-4: no modifica la lista original y sin ofertas da una lista vacía", () => {
    const copy = [...rows];
    filterByAge(rows, "3", TODAY);
    expect(rows).toEqual(copy);
    expect(filterByAge([], "7", TODAY)).toEqual([]);
  });
});

describe("sortOffers: orden «nuevas» (spec 017, CA-4)", () => {
  it("CA-4: fecha efectiva descendente, aunque la más reciente tenga peor encaje", () => {
    const sorted = sortOffers(
      [dated("hace3-90", day(-3), { match_score: 90 }), dated("hoy-40", TODAY, { match_score: 40 }), dated("hace7-95", day(-7), { match_score: 95 }), dated("ayer-sin", day(-1))],
      "nuevas",
    );
    expect(idsOf(sorted)).toEqual(["hoy-40", "ayer-sin", "hace3-90", "hace7-95"]);
  });

  it("CA-4: usa posted_on y, sin ella, el día de guardado", () => {
    const sorted = sortOffers(
      [
        dated("publicada-hace5", day(-5), { created_at: "2026-12-14T09:00:00Z" }), // guardada hoy, pero publicada hace 5 días
        dated("guardada-hace2", null, { created_at: "2026-12-12T09:00:00Z" }),
        dated("publicada-hace4", day(-4), { created_at: "2026-12-14T08:00:00Z" }),
      ],
      "nuevas",
    );
    expect(idsOf(sorted)).toEqual(["guardada-hace2", "publicada-hace4", "publicada-hace5"]);
  });

  it("CA-4: a igualdad de fecha, la guardada más tarde arriba", () => {
    const sorted = sortOffers(
      [
        dated("temprano", TODAY, { created_at: "2026-12-14T08:00:00Z", match_score: 99 }),
        dated("tarde", TODAY, { created_at: "2026-12-14T18:00:00Z", match_score: 10 }),
        dated("medio", TODAY, { created_at: "2026-12-14T12:00:00Z", match_score: 50 }),
      ],
      "nuevas",
    );
    expect(idsOf(sorted)).toEqual(["tarde", "medio", "temprano"]);
  });

  it("CA-4: a igualdad de fecha y de momento de guardado, el mejor encaje (las sin valorar al final)", () => {
    const same = { created_at: "2026-12-14T09:00:00Z" };
    const sorted = sortOffers([dated("sin", TODAY, { ...same }), dated("55", TODAY, { ...same, match_score: 55 }), dated("90", TODAY, { ...same, match_score: 90 })], "nuevas");
    expect(idsOf(sorted)).toEqual(["90", "55", "sin"]);
  });

  it("CA-4: no modifica la lista original y sin ofertas da una lista vacía", () => {
    const input = [dated("a", day(-5)), dated("b", TODAY)];
    const copy = [...input];
    expect(idsOf(sortOffers(input, "nuevas"))).toEqual(["b", "a"]);
    expect(input).toEqual(copy);
    expect(sortOffers([], "nuevas")).toEqual([]);
  });

  it("CA-4: el orden «encaje» sigue siendo el de siempre aunque las fechas sean distintas (sin valorar al final)", () => {
    const sorted = sortOffers([dated("hoy-40", TODAY, { match_score: 40 }), dated("hace3-90", day(-3), { match_score: 90 }), dated("ayer-sin", day(-1))], "encaje");
    expect(idsOf(sorted)).toEqual(["hace3-90", "hoy-40", "ayer-sin"]);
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
