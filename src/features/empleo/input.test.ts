// Empleo (spec 016, CA-1, CA-2 y CA-3; spec 017, CA-1, CA-2, CA-5 y CA-10 en lo puro): qué se acepta al guardar ofertas
// (con su fecha de publicación dentro de los últimos 7 días y su correo), valoraciones y CV adaptados en texto, y cómo se
// reconoce una oferta repetida. Puro (sin servidor).
import { describe, expect, it } from "vitest";
import { addDays, todayISO } from "@/lib/dates";
import { AdaptedCvInput, JobOfferInput, JobOffersInput, MatchInput, OFFER_WINDOW_DAYS, OfferEmailInput, normalizeUrl, offerKey } from "./input";

const uuid = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
const s = (n: number) => "a".repeat(n);

// ─── CA-1: ofertas ──────────────────────────────────────────────

// Spec 017: «publicada» es obligatoria (salvo en «telefono») y debe estar entre hace 7 días y hoy.
const offer = { titulo: "Desarrollador web", empresa: "Acme", fuente: "linkedin", publicada: todayISO() };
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

  it("CA-1: «publicada» debe ser una fecha real (con la forma YYYY-MM-DD) y no futura", () => {
    const today = todayISO();
    expect(parseOffer({ publicada: addDays(today, 1) }).success, "mañana").toBe(false);
    expect(parseOffer({ publicada: addDays(today, 365) }).success, "dentro de un año").toBe(false);
    for (const publicada of ["2026-02-30", "2026-13-01", "20/12/2026", "2026-1-5", "ayer", ""]) {
      expect(parseOffer({ publicada }).success, publicada).toBe(false);
    }
    expect(parseOffer({ publicada: today }).success, "hoy").toBe(true);
    expect(parseOffer({ publicada: addDays(today, -1) }).success, "ayer").toBe(true);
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

// ─── Spec 017, CA-1: la ventana de 7 días ────────────────────────

describe("JobOfferInput: publicada dentro de los últimos 7 días (spec 017, CA-1)", () => {
  const today = todayISO();
  const withoutDate = { titulo: offer.titulo, empresa: offer.empresa };
  const parseDated = (fields: Record<string, unknown>) => JobOfferInput.safeParse({ ...withoutDate, fuente: "linkedin", ...fields });

  it("CA-1: la ventana es de 7 días", () => {
    expect(OFFER_WINDOW_DAYS).toBe(7);
  });

  it("CA-1: acepta hoy y hace 7 días (y los intermedios)", () => {
    for (const back of [0, 1, 3, 6, 7]) expect(parseDated({ publicada: addDays(today, -back) }).success, `hace ${back} días`).toBe(true);
  });

  it("CA-1: rechaza hace 8 días (y más) con el mensaje de «más de 7 días»", () => {
    for (const back of [8, 30, 365]) {
      const result = parseDated({ publicada: addDays(today, -back) });
      expect(result.success, `hace ${back} días`).toBe(false);
      expect(result.error?.issues[0].message, `hace ${back} días`).toMatch(/más de 7 días/);
    }
    expect(parseDated({ publicada: addDays(today, -8) }).error?.issues[0].message).toBe("La oferta es de hace más de 7 días: solo se guardan las de los últimos 7");
  });

  it("CA-1: rechaza mañana (una fecha futura)", () => {
    expect(parseDated({ publicada: addDays(today, 1) }).success).toBe(false);
  });

  it("CA-1: la fecha es obligatoria en todas las fuentes menos «telefono»", () => {
    for (const fuente of ["linkedin", "infojobs", "indeed", "otro", "correo"]) {
      expect(parseDated({ fuente }).success, `${fuente} sin publicada`).toBe(false);
      expect(parseDated({ fuente, publicada: today }).success, `${fuente} con publicada`).toBe(true);
    }
  });

  it("CA-1: «telefono» sin fecha es válida (su fecha es el día en que se guarda), y con fecha de hoy también", () => {
    expect(parseDated({ fuente: "telefono" }).success).toBe(true);
    expect(parseDated({ fuente: "telefono", publicada: today }).success).toBe(true);
  });

  it("CA-1: en una lista, una oferta fuera de la ventana rechaza todo y el error señala su posición", () => {
    const result = JobOffersInput.safeParse({ ofertas: [offer, { ...offer, titulo: "Vieja", publicada: addDays(today, -8) }, offer] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toContain(1);
    expect(result.error?.issues[0].message).toMatch(/más de 7 días/);
  });
});

// ─── Spec 017, CA-2: el correo de la oferta ──────────────────────

describe("JobOfferInput: para, asunto y mensaje (spec 017, CA-2)", () => {
  const withAddress = (n: number) => `${"a".repeat(n - "@acme.com".length)}@acme.com`;

  it("CA-2: acepta una dirección con formato de correo y también vacía (= sin dirección)", () => {
    for (const para of ["rrhh@acme.com", "laura.gomez@empresa.es"]) expect(parseOffer({ para }).success, para).toBe(true);
    const empty = parseOffer({ para: "" });
    expect(empty.success, "vacía").toBe(true);
    expect((empty.data as { para?: string } | undefined)?.para ?? "").toBe("");
    expect(parseOffer({ para: undefined }).success, "ausente").toBe(true);
  });

  it("CA-2: rechaza una dirección sin «@» o que no es un correo", () => {
    for (const para of ["rrhh.acme.com", "Laura Gómez", "rrhh acme.com"]) expect(parseOffer({ para }).success, para).toBe(false);
  });

  it("CA-2: la dirección de 201 letras se rechaza y la de 200 vale", () => {
    expect(parseOffer({ para: withAddress(201) }).success).toBe(false);
    expect(parseOffer({ para: withAddress(200) }).success).toBe(true);
  });

  it("CA-2: el asunto de 201 letras se rechaza y el de 200 vale", () => {
    expect(parseOffer({ asunto: s(201) }).success).toBe(false);
    expect(parseOffer({ asunto: s(200) }).success).toBe(true);
  });

  it("CA-2: el mensaje de 3 001 letras se rechaza y el de 3 000 vale", () => {
    expect(parseOffer({ mensaje: s(3001) }).success).toBe(false);
    expect(parseOffer({ mensaje: s(3000) }).success).toBe(true);
  });

  it("CA-2: los tres a la vez, con su texto, son válidos", () => {
    const parsed = parseOffer({ fuente: "correo", para: "rrhh@acme.com", asunto: "Candidatura: Desarrollador web", mensaje: "Hola,\n\nMe interesa el puesto.\n\nAdjunto mi CV." });
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({ para: "rrhh@acme.com", asunto: "Candidatura: Desarrollador web", mensaje: "Hola,\n\nMe interesa el puesto.\n\nAdjunto mi CV." });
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

// ─── Spec 017, CA-5: CV adaptado en texto ───────────────────────

describe("AdaptedCvInput (spec 017, CA-5)", () => {
  const adapted = { id: uuid, cv: "## Experiencia\n\n- Desarrolladora backend en Ñandú Software (2022 - 2024)" };
  const parseAdapted = (fields: Record<string, unknown>) => AdaptedCvInput.safeParse({ ...adapted, ...fields });

  it("CA-5: acepta el CV en texto, con y sin carta", () => {
    expect(AdaptedCvInput.safeParse(adapted).success).toBe(true);
    expect(parseAdapted({ carta: "Hola, me interesa el puesto." }).success).toBe(true);
    expect(parseAdapted({ carta: undefined }).success).toBe(true);
  });

  it("CA-5: exige una id uuid", () => {
    for (const id of ["123", "", "no-es-uuid"]) expect(parseAdapted({ id }).success, id).toBe(false);
    expect(parseAdapted({ id: undefined }).success).toBe(false);
  });

  it("CA-5: el CV de 1 a 20 000 letras; vacío, de solo espacios y de 20 001 se rechazan", () => {
    for (const cv of ["", "   ", "\n\n", s(20_001)]) expect(parseAdapted({ cv }).success, JSON.stringify(cv.slice(0, 10))).toBe(false);
    for (const cv of ["a", s(20_000)]) expect(parseAdapted({ cv }).success, `${cv.length} letras`).toBe(true);
    expect(parseAdapted({ cv: undefined }).success).toBe(false);
  });

  it("CA-5: el CV ya no es un objeto (el de la spec 016 se rechaza)", () => {
    const structured = { nombre: "Ana Pérez", contacto: ["ana@example.com"], experiencia: [{ puesto: "Dev", empresa: "Acme", periodo: "2022", puntos: ["Hice cosas"] }] };
    expect(parseAdapted({ cv: structured }).success).toBe(false);
  });

  it("CA-5: la carta admite hasta 3 000 letras (3 001 no)", () => {
    expect(parseAdapted({ carta: s(3000) }).success).toBe(true);
    expect(parseAdapted({ carta: s(3001) }).success).toBe(false);
  });
});

// ─── Spec 017, CA-10 (parte pura): el correo de una oferta que ya existe ───

describe("OfferEmailInput (spec 017, CA-10)", () => {
  const email = { id: uuid, asunto: "Candidatura: Desarrollador web", mensaje: "Hola, me interesa el puesto. Adjunto mi CV." };
  const parseEmail = (fields: Record<string, unknown>) => OfferEmailInput.safeParse({ ...email, ...fields });

  it("CA-10: acepta asunto y mensaje, con y sin dirección", () => {
    expect(OfferEmailInput.safeParse(email).success).toBe(true);
    expect(parseEmail({ para: "rrhh@acme.com" }).success).toBe(true);
    expect(parseEmail({ para: undefined }).success).toBe(true);
  });

  it("CA-10: exige id uuid, asunto y mensaje", () => {
    for (const id of ["123", "", "no-es-uuid"]) expect(parseEmail({ id }).success, id).toBe(false);
    expect(parseEmail({ asunto: undefined }).success, "sin asunto").toBe(false);
    expect(parseEmail({ mensaje: undefined }).success, "sin mensaje").toBe(false);
    for (const asunto of ["", "   "]) expect(parseEmail({ asunto }).success, `asunto ${JSON.stringify(asunto)}`).toBe(false);
    for (const mensaje of ["", "   "]) expect(parseEmail({ mensaje }).success, `mensaje ${JSON.stringify(mensaje)}`).toBe(false);
  });

  it("CA-10: el asunto admite 200 letras (201 no) y el mensaje 3 000 (3 001 no)", () => {
    expect(parseEmail({ asunto: s(200) }).success).toBe(true);
    expect(parseEmail({ asunto: s(201) }).success).toBe(false);
    expect(parseEmail({ mensaje: s(3000) }).success).toBe(true);
    expect(parseEmail({ mensaje: s(3001) }).success).toBe(false);
  });

  it("CA-10: la dirección debe tener formato de correo (sin «@» se rechaza)", () => {
    expect(parseEmail({ para: "rrhh.acme.com" }).success).toBe(false);
    expect(parseEmail({ para: "Laura Gómez" }).success).toBe(false);
  });
});
