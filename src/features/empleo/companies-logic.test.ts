// Empresas cercanas (spec 018, CA-3): las siguientes empresas a las que enviar el CV (las 10 pendientes más cercanas), qué pestaña
// de «?ver=» se enseña, los contadores de las tres pastillas y la edad de los datos de Google. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { companyView, countByView, dataAgeDays, nextCompanies } from "./companies-logic";

type Row = { id: string; name: string; distance_km: number; status: "pendiente" | "enviada" | "descartada" };
const row = (id: string, distance_km: number, status: Row["status"] = "pendiente", name = `Empresa ${id}`): Row => ({ id, name, distance_km, status });
const idsOf = (rows: Row[]) => rows.map((r) => r.id);

// ─── nextCompanies ──────────────────────────────────────────────

describe("nextCompanies (spec 018, CA-3)", () => {
  it("CA-3: las siguientes son las pendientes por distancia ascendente", () => {
    const rows = [row("c", 30.5), row("a", 2.1), row("d", 71), row("b", 12.4)];
    expect(idsOf(nextCompanies(rows))).toEqual(["a", "b", "c", "d"]);
  });

  it("CA-3: a igualdad de distancia, por nombre", () => {
    const rows = [row("1", 5, "pendiente", "Zeta Soft"), row("2", 5, "pendiente", "Alfa Web"), row("3", 5, "pendiente", "Mega Data"), row("4", 4.9, "pendiente", "Última")];
    expect(idsOf(nextCompanies(rows))).toEqual(["4", "2", "3", "1"]);
  });

  it("CA-3: como mucho 10 por defecto, las 10 más cercanas", () => {
    const rows = Array.from({ length: 15 }, (_, i) => row(`e${i}`, 15 - i));
    const next = nextCompanies(rows);
    expect(next).toHaveLength(10);
    expect(idsOf(next)).toEqual(["e14", "e13", "e12", "e11", "e10", "e9", "e8", "e7", "e6", "e5"]);
  });

  it("CA-3: con menos de 10 pendientes salen todas, y con ninguna, una lista vacía", () => {
    expect(nextCompanies([row("a", 1), row("b", 2), row("c", 3)])).toHaveLength(3);
    expect(nextCompanies([])).toEqual([]);
    expect(nextCompanies([row("a", 1, "enviada"), row("b", 2, "descartada")])).toEqual([]);
  });

  it("CA-3: ni las enviadas ni las descartadas entran, aunque sean las más cercanas", () => {
    const rows = [row("enviada", 0.5, "enviada"), row("descartada", 0.7, "descartada"), row("a", 9), row("b", 3)];
    expect(idsOf(nextCompanies(rows))).toEqual(["b", "a"]);
  });

  it("CA-3: al marcar una como enviada entra la siguiente más cercana en su lugar (la undécima)", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`e${i + 1}`, i + 1));
    expect(idsOf(nextCompanies(rows))).toEqual(["e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "e10"]);
    const after = rows.map((r) => (r.id === "e1" ? { ...r, status: "enviada" as const } : r));
    expect(idsOf(nextCompanies(after))).toEqual(["e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "e10", "e11"]);
  });

  it("CA-3: el segundo argumento cambia cuántas salen", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`e${i}`, i + 1));
    expect(nextCompanies(rows, 3)).toHaveLength(3);
    expect(nextCompanies(rows, 12)).toHaveLength(12);
    expect(nextCompanies(rows, 20)).toHaveLength(12);
    expect(nextCompanies(rows, 0)).toEqual([]);
  });

  it("CA-3: no cambia la lista de entrada ni su orden", () => {
    const rows = [row("c", 30), row("a", 2), row("b", 12)];
    const copy = rows.map((r) => ({ ...r }));
    nextCompanies(rows);
    expect(rows).toEqual(copy);
  });

  it("CA-3: devuelve las mismas filas (con todos sus campos), no copias recortadas", () => {
    const full = { ...row("a", 2), website: "https://a.example.com", email_subject: "Asunto" };
    expect(nextCompanies([full])[0]).toMatchObject({ website: "https://a.example.com", email_subject: "Asunto" });
  });
});

// ─── companyView (?ver=) ────────────────────────────────────────

describe("companyView (spec 018, CA-3)", () => {
  it("CA-3: reconoce «siguientes», «enviadas» y «descartadas»", () => {
    expect(companyView("siguientes")).toBe("siguientes");
    expect(companyView("enviadas")).toBe("enviadas");
    expect(companyView("descartadas")).toBe("descartadas");
  });

  it("CA-3: sin valor o con un valor que no vale cae en «siguientes»", () => {
    for (const value of [undefined, null, "", "otra", "Enviadas", "ENVIADAS", "enviada", "descartada", "pendiente", "todas", "1"]) {
      expect(companyView(value as string | undefined), JSON.stringify(value)).toBe("siguientes");
    }
  });
});

// ─── countByView ────────────────────────────────────────────────

describe("countByView (spec 018, CA-3)", () => {
  const rows = [
    ...Array.from({ length: 12 }, (_, i) => row(`p${i}`, i + 1)),
    row("e1", 1, "enviada"),
    row("e2", 2, "enviada"),
    row("e3", 2, "enviada"),
    row("d1", 3, "descartada"),
  ];

  it("CA-3: cuenta las pendientes, las enviadas y las descartadas", () => {
    expect(countByView(rows)).toEqual({ siguientes: 12, enviadas: 3, descartadas: 1 });
  });

  it("CA-3: los tres contadores suman todas las empresas", () => {
    const counts = countByView(rows);
    expect(counts.siguientes + counts.enviadas + counts.descartadas).toBe(rows.length);
  });

  it("CA-3: sin empresas, todo a cero", () => {
    expect(countByView([])).toEqual({ siguientes: 0, enviadas: 0, descartadas: 0 });
  });

  it("CA-3: marcar una como enviada pasa una del primer contador al segundo", () => {
    const after = rows.map((r) => (r.id === "p0" ? { ...r, status: "enviada" as const } : r));
    expect(countByView(after)).toEqual({ siguientes: 11, enviadas: 4, descartadas: 1 });
  });
});

// ─── dataAgeDays ────────────────────────────────────────────────

describe("dataAgeDays (spec 018, 2.1 y D-043)", () => {
  const today = "2026-12-15";

  it("los datos de hoy tienen 0 días", () => {
    expect(dataAgeDays("2026-12-15T08:00:00Z", today)).toBe(0);
  });

  it("cuenta los días enteros que han pasado (10, 30 y 31)", () => {
    expect(dataAgeDays("2026-12-05T10:00:00Z", today)).toBe(10);
    expect(dataAgeDays(`${addDays(today, -30)}T10:00:00Z`, today)).toBe(30);
    expect(dataAgeDays(`${addDays(today, -31)}T10:00:00Z`, today)).toBe(31);
  });

  it("un día es «ayer»: 1", () => {
    expect(dataAgeDays("2026-12-14T12:00:00Z", today)).toBe(1);
  });

  it("cuenta en días de Madrid: las 23:30 UTC del 14 ya son el día 15 en Madrid", () => {
    expect(dataAgeDays("2026-12-14T23:30:00Z", today)).toBe(0);
    expect(dataAgeDays("2026-12-14T22:30:00Z", today)).toBe(1);
  });

  it("acepta el formato con zona de Postgres (+00:00) y con microsegundos", () => {
    expect(dataAgeDays("2026-12-05T10:00:00.123456+00:00", today)).toBe(10);
  });
});
