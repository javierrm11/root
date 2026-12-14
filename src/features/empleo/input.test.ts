// Empleo (spec 016, CA-1, CA-2, CA-3 y CA-5): qué se acepta al guardar ofertas, valoraciones y CV adaptados,
// y cómo se reconoce una oferta repetida. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { addDays, todayISO } from "@/lib/dates";
import { CvInput, JobOfferInput, JobOffersInput, MatchInput, normalizeUrl, offerKey } from "./input";

const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
const s = (n: number) => "a".repeat(n);

// ─── CA-1: ofertas ──────────────────────────────────────────────

const offer = { titulo: "Desarrollador web", empresa: "Acme", fuente: "linkedin" };
const parseOffer = (fields: Record<string, unknown>) => JobOfferInput.safeParse({ ...offer, ...fields });

describe("JobOfferInput (CA-1)", () => {
  it("CA-1: acepta lo mínimo y también todos los campos opcionales", () => {
    expect(JobOfferInput.safeParse(offer).success).toBe(true);
    const full = {
      ...offer,
      url: "https://www.linkedin.com/jobs/view/123",
      ubicacion: "Madrid · híbrido",
      salario: "30-35 k€",
      descripcion: "Funciones, requisitos y condiciones.",
      contacto: "Laura Gómez, laura@acme.com",
      publicada: todayISO(),
    };
    expect(JobOfferInput.safeParse(full).success).toBe(true);
  });

  it("CA-1: el título vacío o de solo espacios se rechaza, y el de 161 letras también; el de 160 vale", () => {
    for (const titulo of ["", "   "]) expect(parseOffer({ titulo }).success, JSON.stringify(titulo)).toBe(false);
    expect(parseOffer({ titulo: s(161) }).success).toBe(false);
    expect(parseOffer({ titulo: s(160) }).success).toBe(true);
    expect(parseOffer({ titulo: undefined }).success).toBe(false);
  });

  it("CA-1: la empresa vacía o de solo espacios se rechaza, y la de 121 letras también; la de 120 vale", () => {
    for (const empresa of ["", "   "]) expect(parseOffer({ empresa }).success, JSON.stringify(empresa)).toBe(false);
    expect(parseOffer({ empresa: s(121) }).success).toBe(false);
    expect(parseOffer({ empresa: s(120) }).success).toBe(true);
    expect(parseOffer({ empresa: undefined }).success).toBe(false);
  });

  it("CA-1: la fuente solo puede ser una de las seis", () => {
    for (const fuente of ["linkedin", "infojobs", "indeed", "otro", "correo", "telefono"]) {
      expect(parseOffer({ fuente }).success, fuente).toBe(true);
    }
    for (const fuente of ["twitter", "LinkedIn", "", "teléfono"]) expect(parseOffer({ fuente }).success, fuente).toBe(false);
    expect(parseOffer({ fuente: undefined }).success).toBe(false);
  });

  it("CA-1: la url solo admite http y https (nada de javascript:, ftp: ni sin esquema)", () => {
    for (const url of ["javascript:alert(1)", "ftp://acme.com/empleo", "acme.com/empleo", "//acme.com/empleo", "data:text/html,hola"]) {
      expect(parseOffer({ url }).success, url).toBe(false);
    }
    for (const url of ["http://acme.com/empleo", "https://acme.com/empleo?id=1"]) expect(parseOffer({ url }).success, url).toBe(true);
    expect(parseOffer({ url: undefined }).success).toBe(true);
  });

  it("CA-1: la url de 2 001 letras se rechaza y la de 2 000 vale", () => {
    const base = "https://acme.com/";
    expect(parseOffer({ url: base + s(2001 - base.length) }).success).toBe(false);
    expect(parseOffer({ url: base + s(2000 - base.length) }).success).toBe(true);
  });

  it("CA-1: la descripción de 8 001 letras se rechaza y la de 8 000 vale", () => {
    expect(parseOffer({ descripcion: s(8001) }).success).toBe(false);
    expect(parseOffer({ descripcion: s(8000) }).success).toBe(true);
  });

  it("CA-1: el contacto de 201 letras se rechaza y el de 200 vale", () => {
    expect(parseOffer({ contacto: s(201) }).success).toBe(false);
    expect(parseOffer({ contacto: s(200) }).success).toBe(true);
  });

  it("CA-1: la ubicación (160) y el salario (120) tienen su límite exacto", () => {
    expect(parseOffer({ ubicacion: s(161) }).success).toBe(false);
    expect(parseOffer({ ubicacion: s(160) }).success).toBe(true);
    expect(parseOffer({ salario: s(121) }).success).toBe(false);
    expect(parseOffer({ salario: s(120) }).success).toBe(true);
  });

  it("CA-1: «publicada» debe ser una fecha real, de hoy o anterior", () => {
    const today = todayISO();
    expect(parseOffer({ publicada: addDays(today, 1) }).success, "mañana").toBe(false);
    expect(parseOffer({ publicada: addDays(today, 365) }).success, "dentro de un año").toBe(false);
    for (const publicada of ["2026-02-30", "2026-13-01", "20/12/2026", "2026-1-5", "ayer", ""]) {
      expect(parseOffer({ publicada }).success, publicada).toBe(false);
    }
    expect(parseOffer({ publicada: today }).success, "hoy").toBe(true);
    expect(parseOffer({ publicada: addDays(today, -1) }).success, "ayer").toBe(true);
    expect(parseOffer({ publicada: "2020-02-29" }).success, "bisiesto").toBe(true);
  });
});

describe("JobOffersInput (CA-1)", () => {
  const many = (n: number) => ({ ofertas: Array.from({ length: n }, (_, i) => ({ ...offer, titulo: `Oferta ${i}` })) });

  it("CA-1: la lista vacía o de 31 se rechaza; la de 1 y la de 30 valen", () => {
    expect(JobOffersInput.safeParse(many(0)).success).toBe(false);
    expect(JobOffersInput.safeParse(many(31)).success).toBe(false);
    expect(JobOffersInput.safeParse(many(1)).success).toBe(true);
    expect(JobOffersInput.safeParse(many(30)).success).toBe(true);
    expect(JobOffersInput.safeParse({}).success).toBe(false);
  });

  it("CA-1: una sola oferta inválida rechaza toda la lista y el error señala su posición", () => {
    const result = JobOffersInput.safeParse({ ofertas: [offer, { ...offer, url: "javascript:alert(1)" }, offer] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toContain(1);
  });
});

// ─── CA-2: clave de oferta ──────────────────────────────────────

describe("offerKey y normalizeUrl (CA-2)", () => {
  const withUrl = (url: string) => offerKey({ ...offer, url });
  const noUrl = (fields: Partial<typeof offer>) => offerKey({ ...offer, ...fields });

  it("CA-2: la misma URL con y sin parámetros de rastreo da la misma clave", () => {
    const clean = "https://www.linkedin.com/jobs/view/123456";
    expect(withUrl(`${clean}?utm_source=x&trk=y`)).toBe(withUrl(clean));
    expect(withUrl(`${clean}?trk=y&utm_medium=email&utm_campaign=z`)).toBe(withUrl(clean));
  });

  it("CA-2: da igual el #ancla, la barra final y las mayúsculas del dominio", () => {
    const clean = "https://acme.com/empleo/42";
    expect(withUrl(`${clean}#aplicar`)).toBe(withUrl(clean));
    expect(withUrl(`${clean}/`)).toBe(withUrl(clean));
    expect(withUrl("https://ACME.com/empleo/42")).toBe(withUrl(clean));
    expect(withUrl("https://Acme.COM/empleo/42/?utm_source=x#aplicar")).toBe(withUrl(clean));
  });

  it("CA-2: una URL con otro id de oferta (?currentJobId=2) da otra clave, también con rastreo de por medio", () => {
    const base = "https://www.linkedin.com/jobs/collections/recommended/";
    expect(withUrl(`${base}?currentJobId=1`)).not.toBe(withUrl(`${base}?currentJobId=2`));
    expect(withUrl(`${base}?currentJobId=2&utm_source=x`)).toBe(withUrl(`${base}?currentJobId=2`));
  });

  it("CA-2: dos URL distintas dan claves distintas", () => {
    expect(withUrl("https://acme.com/empleo/1")).not.toBe(withUrl("https://acme.com/empleo/2"));
  });

  it("CA-2: sin URL, el mismo título y empresa con otras mayúsculas, tildes y espacios dan la misma clave", () => {
    const first = noUrl({ titulo: "Desarrollador Web", empresa: "Acme" });
    expect(noUrl({ titulo: "  desarrollador  WEB ", empresa: "ACME" })).toBe(first);
    expect(noUrl({ titulo: "Técnico de Sistemas" })).toBe(noUrl({ titulo: " tecnico DE   sistemas " }));
    expect(noUrl({ titulo: "Diseñador gráfico" })).toBe(noUrl({ titulo: "DISEÑADOR  GRAFICO" }));
  });

  it("CA-2: sin URL, otra empresa, otro título u otra fuente dan otra clave", () => {
    const first = noUrl({});
    expect(noUrl({ empresa: "Beta" })).not.toBe(first);
    expect(noUrl({ titulo: "Desarrollador backend" })).not.toBe(first);
    expect(noUrl({ fuente: "infojobs" })).not.toBe(first);
  });

  it("CA-2: la clave es un texto no vacío, siempre el mismo para la misma oferta", () => {
    const key = noUrl({});
    expect(typeof key).toBe("string");
    expect(key.length).toBeGreaterThan(0);
    expect(noUrl({})).toBe(key);
    expect(withUrl("https://acme.com/empleo/1").length).toBeGreaterThan(0);
  });

  it("CA-2: normalizeUrl quita el rastreo y el «#», conserva el id de la oferta y es idempotente", () => {
    const normalized = normalizeUrl("https://ACME.com/empleo/42/?currentJobId=7&utm_source=x&trk=y#aplicar");
    expect(normalized).not.toContain("utm_source");
    expect(normalized).not.toContain("trk=");
    expect(normalized).not.toContain("#");
    expect(normalized).toContain("currentJobId=7");
    expect(normalized).toContain("acme.com");
    expect(normalizeUrl(normalized)).toBe(normalized);
  });
});

// ─── CA-3: valoración ───────────────────────────────────────────

const match = {
  id: uuid,
  encaje: 82,
  veredicto: "adaptar",
  resumen: "Encaja bien en backend, le falta Docker.",
  cuadra: ["Node.js y TypeScript"],
  falta: [{ texto: "Docker en producción", gravedad: "bloquea" }],
  no_cuadra: ["Sueldo por debajo de lo que buscas"],
  consejo: "Matiza el proyecto de la tienda online.",
};
const parseMatch = (fields: Record<string, unknown>) => MatchInput.safeParse({ ...match, ...fields });

describe("MatchInput (CA-3)", () => {
  it("CA-3: acepta una valoración completa y también sin consejo", () => {
    expect(MatchInput.safeParse(match).success).toBe(true);
    expect(parseMatch({ consejo: undefined }).success).toBe(true);
  });

  it("CA-3: el encaje debe ser un entero de 0 a 100 (acepta 0 y 100; rechaza 101, -1 y 7,5)", () => {
    for (const encaje of [101, -1, 7.5, "82", Number.NaN]) expect(parseMatch({ encaje }).success, String(encaje)).toBe(false);
    for (const encaje of [0, 100, 50]) expect(parseMatch({ encaje }).success, String(encaje)).toBe(true);
    expect(parseMatch({ encaje: undefined }).success).toBe(false);
  });

  it("CA-3: el veredicto solo puede ser aplicar, adaptar o descartar", () => {
    for (const veredicto of ["aplicar", "adaptar", "descartar"]) expect(parseMatch({ veredicto }).success, veredicto).toBe(true);
    for (const veredicto of ["quizá", "", "Aplicar"]) expect(parseMatch({ veredicto }).success, veredicto).toBe(false);
    expect(parseMatch({ veredicto: undefined }).success).toBe(false);
  });

  it("CA-3: el resumen vacío o de 601 letras se rechaza; el de 1 y el de 600 valen", () => {
    for (const resumen of ["", "   ", s(601)]) expect(parseMatch({ resumen }).success, resumen.slice(0, 10)).toBe(false);
    for (const resumen of ["a", s(600)]) expect(parseMatch({ resumen }).success).toBe(true);
  });

  it("CA-3: cuadra y no_cuadra admiten hasta 10 frases de hasta 200 letras", () => {
    for (const field of ["cuadra", "no_cuadra"]) {
      expect(parseMatch({ [field]: Array.from({ length: 10 }, () => s(200)) }).success, `${field}: 10 de 200`).toBe(true);
      expect(parseMatch({ [field]: Array.from({ length: 11 }, () => "x") }).success, `${field}: 11`).toBe(false);
      expect(parseMatch({ [field]: [s(201)] }).success, `${field}: 201 letras`).toBe(false);
    }
  });

  it("CA-3: falta admite hasta 10 puntos con su gravedad (bloquea, pesa o menor) y frases de hasta 200 letras", () => {
    const gap = (gravedad: string, texto = "Algo") => ({ texto, gravedad });
    expect(parseMatch({ falta: Array.from({ length: 10 }, () => gap("pesa", s(200))) }).success).toBe(true);
    expect(parseMatch({ falta: Array.from({ length: 11 }, () => gap("pesa")) }).success, "11 puntos").toBe(false);
    expect(parseMatch({ falta: [gap("pesa", s(201))] }).success, "201 letras").toBe(false);
    for (const gravedad of ["bloquea", "pesa", "menor"]) expect(parseMatch({ falta: [gap(gravedad)] }).success, gravedad).toBe(true);
    for (const gravedad of ["grave", "", "Bloquea"]) expect(parseMatch({ falta: [gap(gravedad)] }).success, gravedad).toBe(false);
    expect(parseMatch({ falta: [{ texto: "Algo" }] }).success, "sin gravedad").toBe(false);
  });

  it("CA-3: el consejo de 601 letras se rechaza y el de 600 vale", () => {
    expect(parseMatch({ consejo: s(601) }).success).toBe(false);
    expect(parseMatch({ consejo: s(600) }).success).toBe(true);
  });

  it("CA-3: la id debe ser uuid", () => {
    for (const id of ["123", "", "no-es-uuid"]) expect(parseMatch({ id }).success, id).toBe(false);
    expect(parseMatch({ id: undefined }).success).toBe(false);
  });
});

// ─── CA-5: CV adaptado ──────────────────────────────────────────

const job = (n = 0) => ({ puesto: `Desarrollador ${n}`, empresa: "Acme", periodo: "2022 - 2024", puntos: ["Hice una cosa importante"] });
const cv = {
  nombre: "Ana Pérez",
  titular: "Desarrolladora web",
  contacto: ["ana@example.com", "Madrid"],
  resumen: "Desarrolladora con tres años de experiencia.",
  experiencia: [job()],
  proyectos: [{ nombre: "Tienda online", descripcion: "Una tienda con pagos.", tecnologias: ["Next.js", "Stripe"] }],
  formacion: [{ titulo: "Grado en Informática", centro: "USC", periodo: "2018 - 2022" }],
  habilidades: [{ grupo: "Lenguajes", items: ["TypeScript", "SQL"] }],
  idiomas: ["Español (nativo)", "Inglés (B2)"],
};
const parseCv = (fields: Record<string, unknown>) => CvInput.safeParse({ ...cv, ...fields });
/** Un CV con solo el nombre, un contacto y las secciones que se indiquen. */
const only = (sections: Record<string, unknown>) => CvInput.safeParse({ nombre: "Ana Pérez", contacto: ["ana@example.com"], ...sections });

describe("CvInput (CA-5)", () => {
  it("CA-5: acepta un CV completo", () => {
    expect(CvInput.safeParse(cv).success).toBe(true);
  });

  it("CA-5: exige el nombre (1 a 120 letras)", () => {
    for (const nombre of ["", "   ", s(121)]) expect(parseCv({ nombre }).success, nombre.slice(0, 10)).toBe(false);
    expect(parseCv({ nombre: s(120) }).success).toBe(true);
    expect(parseCv({ nombre: undefined }).success).toBe(false);
  });

  it("CA-5: exige al menos una de experiencia, proyectos o formación", () => {
    expect(only({}).success, "ninguna").toBe(false);
    expect(only({ experiencia: [], proyectos: [], formacion: [] }).success, "las tres vacías").toBe(false);
    expect(only({ habilidades: cv.habilidades, idiomas: cv.idiomas, resumen: "Hola" }).success, "solo habilidades e idiomas").toBe(false);
    expect(only({ experiencia: cv.experiencia }).success, "solo experiencia").toBe(true);
    expect(only({ proyectos: cv.proyectos }).success, "solo proyectos").toBe(true);
    expect(only({ formacion: cv.formacion }).success, "solo formación").toBe(true);
  });

  it("CA-5: la experiencia admite 10 empleos (11 no) con hasta 8 puntos (9 no) de hasta 300 letras (301 no)", () => {
    expect(parseCv({ experiencia: Array.from({ length: 10 }, (_, i) => job(i)) }).success).toBe(true);
    expect(parseCv({ experiencia: Array.from({ length: 11 }, (_, i) => job(i)) }).success, "11 empleos").toBe(false);
    expect(parseCv({ experiencia: [{ ...job(), puntos: Array.from({ length: 8 }, () => "x") }] }).success).toBe(true);
    expect(parseCv({ experiencia: [{ ...job(), puntos: Array.from({ length: 9 }, () => "x") }] }).success, "9 puntos").toBe(false);
    expect(parseCv({ experiencia: [{ ...job(), puntos: [s(300)] }] }).success).toBe(true);
    expect(parseCv({ experiencia: [{ ...job(), puntos: [s(301)] }] }).success, "punto de 301").toBe(false);
  });

  it("CA-5: el contacto admite 6 líneas (7 no) de hasta 120 letras", () => {
    expect(parseCv({ contacto: Array.from({ length: 6 }, () => s(120)) }).success).toBe(true);
    expect(parseCv({ contacto: Array.from({ length: 7 }, () => "x") }).success, "7 líneas").toBe(false);
    expect(parseCv({ contacto: [s(121)] }).success, "línea de 121").toBe(false);
  });

  it("CA-5: el resumen admite 800 letras (801 no) y el titular 160 (161 no)", () => {
    expect(parseCv({ resumen: s(800) }).success).toBe(true);
    expect(parseCv({ resumen: s(801) }).success).toBe(false);
    expect(parseCv({ titular: s(160) }).success).toBe(true);
    expect(parseCv({ titular: s(161) }).success).toBe(false);
  });

  it("CA-5: proyectos (8 de 400 letras y 12 tecnologías), formación (8), habilidades (8 grupos de 20) e idiomas (6 de 60)", () => {
    const project = (fields: Record<string, unknown> = {}) => ({ nombre: "P", descripcion: "D", tecnologias: ["TS"], ...fields });
    expect(parseCv({ proyectos: Array.from({ length: 8 }, () => project()) }).success).toBe(true);
    expect(parseCv({ proyectos: Array.from({ length: 9 }, () => project()) }).success, "9 proyectos").toBe(false);
    expect(parseCv({ proyectos: [project({ descripcion: s(400) })] }).success).toBe(true);
    expect(parseCv({ proyectos: [project({ descripcion: s(401) })] }).success, "descripción de 401").toBe(false);
    expect(parseCv({ proyectos: [project({ tecnologias: Array.from({ length: 12 }, () => "x") })] }).success).toBe(true);
    expect(parseCv({ proyectos: [project({ tecnologias: Array.from({ length: 13 }, () => "x") })] }).success, "13 tecnologías").toBe(false);

    const study = { titulo: "T", centro: "C", periodo: "2020" };
    expect(parseCv({ formacion: Array.from({ length: 8 }, () => study) }).success).toBe(true);
    expect(parseCv({ formacion: Array.from({ length: 9 }, () => study) }).success, "9 estudios").toBe(false);

    const skills = (n: number, items: number) => Array.from({ length: n }, () => ({ grupo: "G", items: Array.from({ length: items }, () => "x") }));
    expect(parseCv({ habilidades: skills(8, 20) }).success).toBe(true);
    expect(parseCv({ habilidades: skills(9, 1) }).success, "9 grupos").toBe(false);
    expect(parseCv({ habilidades: skills(1, 21) }).success, "21 habilidades").toBe(false);

    expect(parseCv({ idiomas: Array.from({ length: 6 }, () => s(60)) }).success).toBe(true);
    expect(parseCv({ idiomas: Array.from({ length: 7 }, () => "x") }).success, "7 idiomas").toBe(false);
    expect(parseCv({ idiomas: [s(61)] }).success, "idioma de 61").toBe(false);
  });

  it("CA-5: el total no pasa de 30 000 letras, aunque cada campo respete su límite", () => {
    const filledJobs = Array.from({ length: 10 }, (_, i) => ({ ...job(i), puntos: Array.from({ length: 8 }, () => s(300)) }));
    const filledProjects = Array.from({ length: 8 }, () => ({ nombre: "P", descripcion: s(400), tecnologias: ["TS"] }));
    const common = { nombre: "Ana", titular: s(160), contacto: Array.from({ length: 6 }, () => s(120)), resumen: s(800) };

    // 24 000 + 3 200 + 800 + 720 + 280 + cabeceras: cerca del tope, por debajo.
    const near = CvInput.safeParse({ ...common, experiencia: filledJobs, proyectos: filledProjects });
    expect(near.success, JSON.stringify(near.error?.issues[0])).toBe(true);

    // Con 4 800 letras de habilidades se pasa del tope aunque ningún campo se pase de su límite.
    const skills = Array.from({ length: 8 }, () => ({ grupo: "G", items: Array.from({ length: 20 }, () => s(30)) }));
    const over = CvInput.safeParse({ ...common, experiencia: filledJobs, proyectos: filledProjects, habilidades: skills });
    expect(over.success).toBe(false);
    expect(over.error?.issues[0].message).toMatch(/30[\s. ]?000/);
  });
});
