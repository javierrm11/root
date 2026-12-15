// Empresas cercanas (spec 018, CA-1 y CA-4 en lo puro): la distancia en línea recta desde Villafranca de Córdoba, las constantes
// de la búsqueda y qué se acepta al guardar los correos de las empresas (hasta 10 por llamada, sin ids repetidas, con la
// dirección opcional). Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { COMPANY_HOME, COMPANY_MAX_KM, COMPANY_PAGE_SIZE, COMPANY_QUERIES, CompanyEmailInput, CompanyEmailsInput, distanceKm } from "./companies-input";

const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
const ids = Array.from({ length: 12 }, (_, i) => `0b8e7a0e-3f1c-4d8e-9a55-${String(i).padStart(12, "0")}`);
const s = (n: number) => "a".repeat(n);
const withAddress = (n: number) => `${"a".repeat(n - "@acme.com".length)}@acme.com`;

// ─── CA-1: distancia y constantes ───────────────────────────────

describe("distanceKm y constantes (spec 018, CA-1)", () => {
  const CORDOBA = { lat: 37.888, lng: -4.779 };

  it("CA-1: de Villafranca de Córdoba a Córdoba capital hay entre 19 y 25 km", () => {
    const km = distanceKm(COMPANY_HOME, CORDOBA);
    expect(km).toBeGreaterThanOrEqual(19);
    expect(km).toBeLessThanOrEqual(25);
  });

  it("CA-1: de un punto a sí mismo la distancia es 0 (también Villafranca consigo misma)", () => {
    expect(distanceKm(COMPANY_HOME, COMPANY_HOME)).toBe(0);
    expect(distanceKm(CORDOBA, CORDOBA)).toBe(0);
    expect(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
  });

  it("CA-1: entre dos puntos conocidos sale la distancia en línea recta (un grado de latitud, 111 km; Madrid a Barcelona, 505 km)", () => {
    expect(distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 0);
    const madridBarcelona = distanceKm({ lat: 40.4168, lng: -3.7038 }, { lat: 41.3874, lng: 2.1686 });
    expect(madridBarcelona).toBeGreaterThan(500);
    expect(madridBarcelona).toBeLessThan(510);
  });

  it("CA-1: es simétrica y se redondea a 1 decimal", () => {
    const there = distanceKm(COMPANY_HOME, CORDOBA);
    const back = distanceKm(CORDOBA, COMPANY_HOME);
    expect(back).toBe(there);
    for (const value of [there, distanceKm({ lat: 40.4168, lng: -3.7038 }, { lat: 41.3874, lng: 2.1686 })]) {
      expect(Math.round(value * 10) / 10, `${value} tiene más de 1 decimal`).toBe(value);
    }
  });

  it("CA-1: Villafranca es el centro de la búsqueda (con nombre y coordenadas de Andalucía) y el corte son 80 km", () => {
    expect(COMPANY_HOME.name).toBe("Villafranca de Córdoba");
    expect(COMPANY_HOME.lat).toBeGreaterThan(37.8);
    expect(COMPANY_HOME.lat).toBeLessThan(38.1);
    expect(COMPANY_HOME.lng).toBeGreaterThan(-4.8);
    expect(COMPANY_HOME.lng).toBeLessThan(-4.4);
    expect(COMPANY_MAX_KM).toBe(80);
    expect(COMPANY_PAGE_SIZE).toBe(20);
  });
});

// ─── CA-4: los correos de las empresas ──────────────────────────

describe("CompanyEmailInput (spec 018, CA-4)", () => {
  const email = { id: uuid, asunto: "Candidatura: desarrollo web", mensaje: "Hola, me interesa trabajar con vosotros. Adjunto mi CV." };
  const parse = (fields: Record<string, unknown>) => CompanyEmailInput.safeParse({ ...email, ...fields });

  it("CA-4: acepta id, asunto y mensaje, con y sin dirección", () => {
    expect(CompanyEmailInput.safeParse(email).success).toBe(true);
    expect(parse({ para: "rrhh@tecnova.es" }).success).toBe(true);
    expect(parse({ para: undefined }).success).toBe(true);
  });

  it("CA-4: la dirección vacía vale como ausente", () => {
    const empty = parse({ para: "" });
    expect(empty.success).toBe(true);
    expect(empty.data?.para ?? "").toBe("");
    expect(parse({ para: "   " }).success, "solo espacios").toBe(true);
  });

  it("CA-4: la dirección sin «@» o que no es un correo se rechaza", () => {
    for (const para of ["rrhh.tecnova.es", "Laura Gómez", "rrhh@", "@tecnova.es", "rrhh@tecnova"]) {
      expect(parse({ para }).success, para).toBe(false);
    }
  });

  it("CA-4: la dirección con varias direcciones se rechaza (separadas por coma, punto y coma o espacio)", () => {
    for (const para of ["a@acme.com, b@acme.com", "a@acme.com,b@acme.com", "a@acme.com; b@acme.com", "a@acme.com b@acme.com"]) {
      expect(parse({ para }).success, para).toBe(false);
    }
  });

  it("CA-4: la dirección de 200 letras vale y la de 201 no", () => {
    expect(parse({ para: withAddress(200) }).success).toBe(true);
    expect(parse({ para: withAddress(201) }).success).toBe(false);
  });

  it("CA-4: el asunto de 200 letras vale y el de 201 no; vacío o ausente se rechaza", () => {
    expect(parse({ asunto: s(200) }).success).toBe(true);
    expect(parse({ asunto: s(201) }).success).toBe(false);
    for (const asunto of ["", "   "]) expect(parse({ asunto }).success, JSON.stringify(asunto)).toBe(false);
    expect(parse({ asunto: undefined }).success).toBe(false);
  });

  it("CA-4: el mensaje de 3 000 letras vale y el de 3 001 no; vacío o ausente se rechaza", () => {
    expect(parse({ mensaje: s(3000) }).success).toBe(true);
    expect(parse({ mensaje: s(3001) }).success).toBe(false);
    for (const mensaje of ["", "   "]) expect(parse({ mensaje }).success, JSON.stringify(mensaje)).toBe(false);
    expect(parse({ mensaje: undefined }).success).toBe(false);
  });

  it("CA-4: la id debe ser uuid", () => {
    for (const id of ["123", "", "no-es-uuid"]) expect(parse({ id }).success, id).toBe(false);
    expect(parse({ id: undefined }).success).toBe(false);
  });
});

describe("CompanyEmailsInput (spec 018, CA-4)", () => {
  const one = (n: number) => ({ id: ids[n], asunto: `Asunto ${n}`, mensaje: `Mensaje ${n}` });
  const many = (n: number) => ({ correos: Array.from({ length: n }, (_, i) => one(i)) });

  it("CA-4: acepta de 1 a 10 correos y rechaza 0 y 11", () => {
    expect(CompanyEmailsInput.safeParse(many(0)).success, "0").toBe(false);
    expect(CompanyEmailsInput.safeParse(many(1)).success, "1").toBe(true);
    expect(CompanyEmailsInput.safeParse(many(10)).success, "10").toBe(true);
    expect(CompanyEmailsInput.safeParse(many(11)).success, "11").toBe(false);
    expect(CompanyEmailsInput.safeParse({}).success, "sin lista").toBe(false);
    expect(CompanyEmailsInput.safeParse({ correos: "uno" }).success, "no es una lista").toBe(false);
  });

  it("CA-4: los límites exactos valen dentro de una lista (asunto de 200, mensaje de 3 000) y pasarse rechaza toda la lista", () => {
    const exact = { id: ids[0], asunto: s(200), mensaje: s(3000), para: withAddress(200) };
    expect(CompanyEmailsInput.safeParse({ correos: [exact] }).success).toBe(true);
    expect(CompanyEmailsInput.safeParse({ correos: [one(1), { ...exact, asunto: s(201) }] }).success).toBe(false);
    expect(CompanyEmailsInput.safeParse({ correos: [one(1), { ...exact, mensaje: s(3001) }] }).success).toBe(false);
  });

  it("CA-4: un solo correo inválido rechaza toda la lista y el error señala su posición", () => {
    const result = CompanyEmailsInput.safeParse({ correos: [one(0), { ...one(1), para: "sin-arroba" }, one(2)] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toContain(1);
  });

  it("CA-4: una id que no es uuid rechaza la lista y señala su posición", () => {
    const result = CompanyEmailsInput.safeParse({ correos: [one(0), one(1), { ...one(2), id: "123" }] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toContain(2);
  });

  it("CA-4: la misma id repetida rechaza la lista", () => {
    const result = CompanyEmailsInput.safeParse({ correos: [one(0), one(1), { ...one(2), id: ids[0] }] });
    expect(result.success).toBe(false);
    // Ids distintas, aunque con el mismo texto, sí valen.
    expect(CompanyEmailsInput.safeParse({ correos: [{ ...one(0) }, { ...one(0), id: ids[1] }] }).success).toBe(true);
  });
});

// ─── CA-2 (parte de constantes): las seis búsquedas fijas ───────

describe("COMPANY_QUERIES (spec 018, CA-2)", () => {
  it("CA-2: hay 6 búsquedas fijas, distintas y en español", () => {
    expect(COMPANY_QUERIES).toHaveLength(6);
    expect(new Set(COMPANY_QUERIES.map((q) => q.toLowerCase())).size).toBe(6);
    for (const query of COMPANY_QUERIES) {
      expect(typeof query).toBe("string");
      expect(query.trim().length, query).toBeGreaterThan(3);
    }
  });

  it("CA-2: cubren desarrollo de software, informática, marketing digital, diseño y desarrollo web, consultoría tecnológica e ingeniería informática", () => {
    const topics = [/desarrollo de software/i, /marketing digital/i, /dise[ñn]o y desarrollo web/i, /consultor[ií]a tecnol[oó]gica/i, /ingenier[ií]a inform[aá]tica/i];
    for (const topic of topics) expect(COMPANY_QUERIES.some((q) => topic.test(q)), String(topic)).toBe(true);
    // «informática» a secas es otra búsqueda distinta de «ingeniería informática».
    expect(COMPANY_QUERIES.filter((q) => /inform[aá]tica/i.test(q)).length).toBeGreaterThanOrEqual(2);
  });
});
