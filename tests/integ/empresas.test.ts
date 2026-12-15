// Empresas cercanas (spec 018, CA-6 a CA-11): buscar en Google Places (con `fetch` simulado: NUNCA se llama a Google de verdad y
// la clave es falsa, puesta y quitada dentro de cada test), repetir la búsqueda sin duplicar ni perder lo que el usuario ya
// hizo, los errores de Google, `ver_empresas` (las 10 pendientes más cercanas), `guardar_correos_empresas` (todo o nada, con
// aviso) y lo que hace el usuario con el estado de cada empresa. Las cuentas están separadas por RLS.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveResume } from "@/features/curriculum/actions";
import { getCompaniesScreen, searchCompanies } from "@/features/empleo/companies";
import { findCompanies, setCompanyStatus } from "@/features/empleo/companies-actions";
import { COMPANY_HOME, COMPANY_QUERIES, distanceKm } from "@/features/empleo/companies-input";
import { MCP_TOOLS } from "@/features/mcp/tools";
import { FILES_BUCKET } from "@/lib/env";
import { runAsUser } from "@/lib/supabase/owner";
import { createTestUser, deleteTestUser, quietOff, type TestUser } from "../support/users";

// Cada test usa su usuario: así las empresas, los avisos y el CV (solo hay uno por cuenta) no se mezclan.
const users: TestUser[] = [];
async function newUser(prefix = "empresas") {
  const user = await createTestUser(prefix);
  users.push(user);
  await quietOff(user);
  return user;
}
afterAll(async () => {
  await Promise.all(users.map((u) => deleteTestUser(u)));
});

type Out = Record<string, unknown>;
type Row = {
  id: string;
  user_id: string;
  place_id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  distance_km: number;
  website: string | null;
  phone: string | null;
  maps_url: string | null;
  status: string;
  sent_at: string | null;
  email_to: string | null;
  email_subject: string | null;
  email_body: string | null;
  email_at: string | null;
  fetched_at: string;
  created_at: string;
};

const PDF = readFileSync("tests/e2e/fixtures/boletin.pdf");
const NOT_FOUND = { error: "Empresa no encontrada" };
const uid = () => randomUUID().slice(0, 8);

// ─── Google simulado ────────────────────────────────────────────

const FAKE_KEY = "AIzaFAKE-places-key-for-tests-0001";
const REAL_KEY = process.env.GOOGLE_PLACES_API_KEY;
const realFetch = globalThis.fetch;

type GoogleCall = { url: string; method: string; headers: Record<string, string>; body: { textQuery?: string; pageToken?: string } & Record<string, unknown> };

beforeEach(() => {
  process.env.GOOGLE_PLACES_API_KEY = FAKE_KEY;
});
afterEach(() => {
  if (REAL_KEY === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
  else process.env.GOOGLE_PLACES_API_KEY = REAL_KEY;
  vi.unstubAllGlobals();
});

const lowerHeaders = (raw: HeadersInit | undefined) => {
  const entries = raw instanceof Headers ? [...raw.entries()] : Array.isArray(raw) ? raw : Object.entries((raw ?? {}) as Record<string, string>);
  return Object.fromEntries(entries.map(([name, value]) => [name.toLowerCase(), String(value)]));
};

/** Una respuesta de error como la de Google (`{ error: { code, message, status } }`). */
const googleError = (status: number, message: string, code = "PERMISSION_DENIED") =>
  new Response(JSON.stringify({ error: { code: status, message, status: code } }), { status, headers: { "content-type": "application/json" } });

/**
 * Sustituye `fetch`: lo que va a Google lo contesta `respond` (un objeto = respuesta 200; una `Response` tal cual; si lanza, es
 * un fallo de red) y se apunta; lo demás (Supabase) sigue por el `fetch` de verdad. Devuelve las llamadas a Google.
 */
function stubGoogle(respond: (call: GoogleCall, index: number) => unknown | Response | Promise<unknown | Response>) {
  const calls: GoogleCall[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.includes("places.googleapis.com")) return realFetch(input, init);
    const call: GoogleCall = { url, method: init?.method ?? "GET", headers: lowerHeaders(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) };
    calls.push(call);
    const out = await respond(call, calls.length - 1);
    return out instanceof Response ? out : Response.json(out);
  });
  return calls;
}

/** Un lugar de la respuesta de Google, a unos km de Villafranca (más lejos cuanto mayor es `n`). */
function gplace(id: string, n: number, fields: Record<string, unknown> = {}) {
  return {
    id,
    displayName: { text: `Empresa ${id}`, languageCode: "es" },
    formattedAddress: `Calle ${n}, Córdoba`,
    location: { latitude: COMPANY_HOME.lat + 0.01 * (n + 1), longitude: COMPANY_HOME.lng },
    websiteUri: `https://${id.toLowerCase()}.example.com`,
    nationalPhoneNumber: `957 00 00 ${String(n).padStart(2, "0")}`,
    businessStatus: "OPERATIONAL",
    googleMapsUri: `https://maps.google.com/?cid=${id}`,
    ...fields,
  };
}
const gplaces = (from: number, count: number) => Array.from({ length: count }, (_, i) => gplace(`P-${from + i}`, from + i));
const isFirstQuery = (call: GoogleCall) => call.body.textQuery === COMPANY_QUERIES[0];

/** Pulsa «Buscar empresas» con el cliente del usuario (la consulta del servidor, con su sesión). */
const search = (user: TestUser) => runAsUser(user.email, () => searchCompanies(user.db)) as Promise<Out>;

// ─── Lecturas y datos de prueba ─────────────────────────────────

const companies = async (user: TestUser) => ((await user.db.from("job_companies").select("*").order("distance_km")).data ?? []) as Row[];
const byPlace = async (user: TestUser, placeId: string) => ((await user.db.from("job_companies").select("*").eq("place_id", placeId).maybeSingle()).data ?? null) as Row | null;
const row = async (user: TestUser, id: string) => ((await user.db.from("job_companies").select("*").eq("id", id).maybeSingle()).data ?? null) as Row | null;
const rowCount = async (user: TestUser) => (await user.db.from("job_companies").select("id", { count: "exact", head: true })).count;
const notices = async (user: TestUser) => (await user.db.from("notifications").select("kind, title, body, url").order("created_at")).data ?? [];

/** Siembra una empresa directamente (sin pasar por Google) y devuelve su fila. */
async function plant(user: TestUser, name: string, distance: number, fields: Record<string, unknown> = {}) {
  const { data, error } = await user.db
    .from("job_companies")
    .insert({ place_id: `p-${uid()}`, name, lat: COMPANY_HOME.lat, lng: COMPANY_HOME.lng, distance_km: distance, ...fields })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo sembrar «${name}»: ${error.message}`);
  return data as Row;
}

function call(user: TestUser, name: string, args: Record<string, unknown> = {}) {
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`No existe la herramienta ${name}`);
  return runAsUser(user.email, () => tool.run(tool.input.parse(args))) as Promise<Out>;
}

/** Lo que devuelve la herramienta cuando falla: su `error`, o el mensaje de la validación si la rechaza antes. */
async function failure(user: TestUser, name: string, args: Record<string, unknown>) {
  const settled = await call(user, name, args).then(
    (out) => out,
    (error: unknown) => ({ error: error instanceof Error ? error.message : String(error) }),
  );
  expect(settled, `${name} debía fallar`).toHaveProperty("error");
  return String(settled.error);
}

/** La lista de empresas de la respuesta de `ver_empresas` (la única propiedad que es una lista). */
type Listed = { id: string; nombre: string; direccion?: string | null; distancia_km: number; web?: string | null; telefono?: string | null; tiene_correo: boolean; para?: string | null };
const listed = (out: Out) => ((out.empresas ?? Object.values(out).find(Array.isArray) ?? []) as Listed[]);

/** Sube el PDF como lo hace el navegador y lo guarda con la acción: el usuario ya tiene CV. */
async function withResume(user: TestUser) {
  const path = `${user.id}/curriculum/${randomUUID()}-cv.pdf`;
  const { error } = await user.db.storage.from(FILES_BUCKET).upload(path, PDF, { contentType: "application/pdf" });
  if (error) throw error;
  const fd = new FormData();
  fd.set("file_path", path);
  fd.set("file_name", "cv.pdf");
  fd.set("file_size", String(PDF.length));
  fd.set("file_mime", "application/pdf");
  expect(await runAsUser(user.email, () => saveResume(fd))).toBeUndefined();
}

// ─── CA-6: buscar empresas ──────────────────────────────────────

describe("searchCompanies: buscar y guardar (CA-6)", () => {
  it("CA-6: con 25 empresas en 2 páginas de la primera búsqueda y las otras vacías, sigue el nextPageToken y guarda las 25 como «pendiente»", async () => {
    const user = await newUser();
    const calls = stubGoogle((c) => {
      if (!isFirstQuery(c)) return {};
      return c.body.pageToken === "TOKEN-2" ? { places: gplaces(20, 5) } : { places: gplaces(0, 20), nextPageToken: "TOKEN-2" };
    });

    const out = await search(user);
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    expect(out).toMatchObject({ nuevas: 25, actualizadas: 0 });

    // Siguió la página 2 de la primera búsqueda y lanzó las otras cinco una vez cada una: 7 llamadas, nunca más de 18.
    expect(calls.length).toBeLessThanOrEqual(18);
    expect(calls).toHaveLength(7);
    expect(calls.filter((c) => c.body.pageToken).map((c) => [c.body.textQuery, c.body.pageToken])).toEqual([[COMPANY_QUERIES[0], "TOKEN-2"]]);
    expect(new Set(calls.map((c) => c.body.textQuery))).toEqual(new Set(COMPANY_QUERIES));

    const rows = await companies(user);
    expect(rows).toHaveLength(25);
    expect(new Set(rows.map((r) => r.place_id))).toEqual(new Set(Array.from({ length: 25 }, (_, i) => `P-${i}`)));
    for (const saved of rows) {
      expect(saved).toMatchObject({ user_id: user.id, status: "pendiente", sent_at: null, email_to: null, email_subject: null, email_body: null, email_at: null });
      expect(saved.name).toBe(`Empresa ${saved.place_id}`);
      expect(saved.website).toBe(`https://${saved.place_id.toLowerCase()}.example.com`);
      expect(saved.maps_url).toBe(`https://maps.google.com/?cid=${saved.place_id}`);
      expect(saved.phone).toMatch(/^957 00 00 \d\d$/);
      expect(saved.address).toMatch(/^Calle \d+, Córdoba$/);
      expect(saved.distance_km).toBeCloseTo(distanceKm(COMPANY_HOME, { lat: saved.lat, lng: saved.lng }), 5);
      expect(saved.fetched_at).not.toBeNull();
    }
    // La más lejana es la de más al norte (P-24, a unos 28 km) y la más cercana la P-0 (a ~1 km).
    expect(rows[0].place_id).toBe("P-0");
    expect(rows[24].place_id).toBe("P-24");
    expect(rows[24].distance_km).toBeGreaterThan(25);
    expect(rows[24].distance_km).toBeLessThan(30);
  });

  it("CA-6: cada llamada a Google es un POST con la clave en la cabecera X-Goog-Api-Key (nunca en la URL ni en el cuerpo)", async () => {
    const user = await newUser();
    const calls = stubGoogle(() => ({}));
    await search(user);

    expect(calls).toHaveLength(6);
    for (const c of calls) {
      expect(c.method).toBe("POST");
      expect(c.url).toBe("https://places.googleapis.com/v1/places:searchText");
      expect(c.headers["x-goog-api-key"]).toBe(FAKE_KEY);
      expect(c.url).not.toContain(FAKE_KEY);
      expect(JSON.stringify(c.body)).not.toContain(FAKE_KEY);
    }
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-6: nunca pasa de 18 llamadas aunque Google siempre diga que hay otra página (3 páginas por cada una de las 6 búsquedas)", { timeout: 60_000 }, async () => {
    // Entre página y página la app espera un poco (hasta 2 s): con 12 páginas de seguimiento, el tiempo por defecto se queda corto.
    const user = await newUser();
    const calls = stubGoogle((_c, index) => ({
      places: Array.from({ length: 20 }, (_, i) => gplace(`Q-${index}-${i}`, i)),
      nextPageToken: `TOKEN-${index}`,
    }));

    const out = await search(user);
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    expect(calls).toHaveLength(18);
    for (const query of COMPANY_QUERIES) expect(calls.filter((c) => c.body.textQuery === query), query).toHaveLength(3);
    expect(await rowCount(user)).toBe(18 * 20);
  });

  it("CA-6: solo guarda las operativas con id y coordenadas a 80 km o menos, y una empresa que sale en varias búsquedas se guarda una sola vez", async () => {
    const user = await newUser();
    stubGoogle((c) => {
      const second = c.body.textQuery === COMPANY_QUERIES[1];
      if (c.body.textQuery === COMPANY_QUERIES[0]) {
        return {
          places: [
            gplace("OK-1", 1),
            gplace("DUP", 2),
            gplace("CERRADA", 3, { businessStatus: "CLOSED_PERMANENTLY" }),
            gplace("SIN-COORDENADAS", 4, { location: undefined }),
            gplace("LEJOS", 5, { location: { latitude: 40.4168, longitude: -3.7038 } }), // Madrid
            gplace("WEB-JS", 6, { websiteUri: "javascript:alert(1)" }),
            { ...gplace("SIN-ID", 7), id: undefined },
          ],
        };
      }
      return second ? { places: [gplace("DUP", 2, { websiteUri: "https://dup-otra-busqueda.example.com" }), gplace("OK-2", 8)] } : {};
    });

    const out = await search(user);
    expect(out).toMatchObject({ nuevas: 4, actualizadas: 0 });
    const rows = await companies(user);
    expect(rows.map((r) => r.place_id).sort()).toEqual(["DUP", "OK-1", "OK-2", "WEB-JS"]);
    for (const saved of rows) expect(saved.distance_km).toBeLessThanOrEqual(80);
    // La web que no es http(s) no se guarda, pero la empresa sí.
    expect((await byPlace(user, "WEB-JS"))!.website).toBeNull();
  });

  it("CA-6: la distancia se guarda con 1 decimal", async () => {
    const user = await newUser();
    stubGoogle((c) => (isFirstQuery(c) ? { places: [gplace("D-1", 3)] } : {}));
    await search(user);
    const saved = (await byPlace(user, "D-1"))!;
    expect(Math.round(saved.distance_km * 10) / 10).toBe(saved.distance_km);
  });

  it("CA-6: pulsar el botón (la acción findCompanies) no da error y guarda las empresas", async () => {
    const user = await newUser();
    stubGoogle((c) => (isFirstQuery(c) ? { places: gplaces(0, 3) } : {}));
    const result = await runAsUser(user.email, () => findCompanies());
    expect((result as { error?: string } | undefined)?.error, JSON.stringify(result)).toBeUndefined();
    expect(await rowCount(user)).toBe(3);
  });
});

// ─── CA-7: repetir la búsqueda ──────────────────────────────────

describe("searchCompanies: repetir la búsqueda (CA-7)", () => {
  const SENT_AT = "2026-12-10T10:00:00.000Z";
  const EMAIL_AT = "2026-12-09T09:00:00.000Z";
  const OLD_FETCH = "2026-10-01T00:00:00.000Z";

  it("CA-7: no duplica, actualiza los datos de Google y fetched_at de la repetida y conserva su estado, sent_at y correo", async () => {
    const user = await newUser();
    stubGoogle((c) => (isFirstQuery(c) ? { places: [gplace("A", 1, { websiteUri: "https://web-vieja.example.com" }), gplace("B", 2), gplace("C", 3)] } : {}));
    await search(user);
    expect(await rowCount(user)).toBe(3);

    // El usuario trabaja: A enviada con su correo, B descartada. Y los datos de Google se hacen viejos.
    const [a, b] = [(await byPlace(user, "A"))!, (await byPlace(user, "B"))!];
    await user.db
      .from("job_companies")
      .update({ status: "enviada", sent_at: SENT_AT, email_to: "rrhh@a.example.com", email_subject: "Asunto de A", email_body: "Mensaje de A", email_at: EMAIL_AT })
      .eq("id", a.id);
    await user.db.from("job_companies").update({ status: "descartada" }).eq("id", b.id);
    await user.db.from("job_companies").update({ fetched_at: OLD_FETCH }).in("place_id", ["A", "B", "C"]);

    // Segunda búsqueda: A sale con otra web, otro nombre, teléfono y dirección; y aparece una nueva (D).
    stubGoogle((c) =>
      isFirstQuery(c)
        ? {
            places: [
              gplace("A", 1, {
                websiteUri: "https://web-nueva.example.com",
                displayName: { text: "Empresa A renombrada", languageCode: "es" },
                nationalPhoneNumber: "957 99 99 99",
                formattedAddress: "Calle Nueva 9, Córdoba",
              }),
              gplace("B", 2),
              gplace("C", 3),
              gplace("D", 4),
            ],
          }
        : {},
    );
    const out = await search(user);
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    expect(out).toMatchObject({ nuevas: 1, actualizadas: 3 });
    expect(await rowCount(user), "no duplica ninguna").toBe(4);

    const updated = (await byPlace(user, "A"))!;
    expect(updated.id, "es la misma fila").toBe(a.id);
    expect(updated).toMatchObject({ website: "https://web-nueva.example.com", name: "Empresa A renombrada", phone: "957 99 99 99", address: "Calle Nueva 9, Córdoba" });
    expect(Date.parse(updated.fetched_at), "fetched_at se refresca").toBeGreaterThan(Date.parse(OLD_FETCH));
    expect(Date.now() - Date.parse(updated.fetched_at)).toBeLessThan(120_000);

    // Lo del usuario se conserva.
    expect(updated.status).toBe("enviada");
    expect(Date.parse(updated.sent_at!)).toBe(Date.parse(SENT_AT));
    expect(updated).toMatchObject({ email_to: "rrhh@a.example.com", email_subject: "Asunto de A", email_body: "Mensaje de A" });
    expect(Date.parse(updated.email_at!)).toBe(Date.parse(EMAIL_AT));
    expect((await byPlace(user, "B"))!.status, "la descartada sigue descartada").toBe("descartada");
    expect((await byPlace(user, "C"))!.status).toBe("pendiente");

    // La nueva entra como pendiente y sin correo.
    expect(await byPlace(user, "D")).toMatchObject({ status: "pendiente", sent_at: null, email_subject: null });
  });

  it("CA-7: actualiza también las coordenadas y la distancia de la repetida", async () => {
    const user = await newUser();
    stubGoogle((c) => (isFirstQuery(c) ? { places: [gplace("MUEVE", 1)] } : {}));
    await search(user);
    const before = (await byPlace(user, "MUEVE"))!;

    stubGoogle((c) => (isFirstQuery(c) ? { places: [gplace("MUEVE", 20)] } : {}));
    await search(user);
    const after = (await byPlace(user, "MUEVE"))!;
    expect(after.id).toBe(before.id);
    expect(after.lat).toBeCloseTo(COMPANY_HOME.lat + 0.21, 5);
    expect(after.distance_km).toBeGreaterThan(before.distance_km);
    expect(after.distance_km).toBeCloseTo(distanceKm(COMPANY_HOME, { lat: after.lat, lng: after.lng }), 5);
  });

  it("CA-7: dos usuarios pueden tener la misma empresa de Google, cada uno la suya", async () => {
    const [a, b] = [await newUser(), await newUser()];
    stubGoogle((c) => (isFirstQuery(c) ? { places: [gplace("COMUN", 1)] } : {}));
    await search(a);
    await search(b);
    expect(await rowCount(a)).toBe(1);
    expect(await rowCount(b)).toBe(1);
    expect((await byPlace(a, "COMUN"))!.id).not.toBe((await byPlace(b, "COMUN"))!.id);

    // Lo que hace uno no cambia lo del otro.
    await markSent(a, "COMUN");
    expect((await byPlace(b, "COMUN"))!.status).toBe("pendiente");
  });
});

async function markSent(user: TestUser, placeId: string) {
  const saved = (await byPlace(user, placeId))!;
  expect(await runAsUser(user.email, () => setCompanyStatus(saved.id, "enviada"))).toBeUndefined();
}

// ─── CA-8: errores ──────────────────────────────────────────────

describe("searchCompanies: errores (CA-8)", () => {
  it("CA-8: sin clave da {error} «Falta la clave de Google Places…», no llama a Google y no guarda nada", async () => {
    const user = await newUser();
    const calls = stubGoogle(() => ({ places: gplaces(0, 5) }));

    for (const clear of [() => delete process.env.GOOGLE_PLACES_API_KEY, () => (process.env.GOOGLE_PLACES_API_KEY = "")]) {
      clear();
      const out = await search(user);
      expect(typeof out.error).toBe("string");
      expect(String(out.error)).toContain("Falta la clave de Google Places");
      expect(String(out.error)).toContain("GOOGLE_PLACES_API_KEY");
    }
    expect(calls, "sin clave no se llama a Google").toHaveLength(0);
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-8: sin clave, la acción findCompanies da {error} con el mismo mensaje", async () => {
    const user = await newUser();
    delete process.env.GOOGLE_PLACES_API_KEY;
    const calls = stubGoogle(() => ({}));
    const result = await runAsUser(user.email, () => findCompanies());
    expect(result).toEqual({ error: expect.stringContaining("Falta la clave de Google Places") });
    expect(calls).toHaveLength(0);
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-8: si Google responde 403 en la segunda llamada, da {error} con el texto de Google, no guarda nada de esa pulsación y el mensaje no lleva la clave", async () => {
    const user = await newUser();
    // Una empresa de una pulsación anterior: no se toca.
    const kept = await plant(user, "Ya estaba", 3.3);
    const calls = stubGoogle((_c, index) => {
      if (index === 0) return { places: gplaces(0, 20), nextPageToken: "TOKEN-2" };
      return googleError(403, "Billing must be enabled for this project to use Places API (New).");
    });

    const out = await search(user);
    expect(calls[1]?.body.pageToken, "el 403 llegó al pedir la segunda página").toBe("TOKEN-2");
    expect(typeof out.error).toBe("string");
    expect(String(out.error)).toContain("Billing must be enabled");
    expect(JSON.stringify(out)).not.toContain(FAKE_KEY);

    // De esa pulsación no se guardó ni una (ni las 20 de la primera llamada).
    const rows = await companies(user);
    expect(rows.map((r) => r.id)).toEqual([kept.id]);
    expect(await row(user, kept.id)).toEqual(kept);
  });

  it("CA-8: aunque Google repita la clave en su mensaje, no se enseña", async () => {
    const user = await newUser();
    stubGoogle(() => googleError(400, `API key not valid (${FAKE_KEY}). Please pass a valid API key.`, "INVALID_ARGUMENT"));
    const out = await search(user);
    expect(typeof out.error).toBe("string");
    expect(String(out.error).length).toBeGreaterThan(0);
    expect(JSON.stringify(out)).not.toContain(FAKE_KEY);
    expect(await rowCount(user)).toBe(0);

    const result = await runAsUser(user.email, () => findCompanies());
    expect(JSON.stringify(result)).not.toContain(FAKE_KEY);
  });

  it("CA-8: con un error de Google (429, 500) en la primera llamada da {error} y no guarda nada", async () => {
    const user = await newUser();
    for (const status of [429, 500]) {
      stubGoogle(() => googleError(status, "Cuota agotada o error del servidor", "RESOURCE_EXHAUSTED"));
      const out = await search(user);
      expect(typeof out.error, String(status)).toBe("string");
      expect(JSON.stringify(out)).not.toContain(FAKE_KEY);
      vi.unstubAllGlobals();
    }
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-8: sin conexión (fetch falla) o con el tiempo agotado da un {error} claro, sin la clave, y no guarda nada", async () => {
    const user = await newUser();
    for (const problem of [new TypeError("fetch failed"), new DOMException("The operation was aborted due to timeout", "TimeoutError")]) {
      stubGoogle((_c, index) => {
        if (index === 0) return { places: gplaces(0, 20), nextPageToken: "TOKEN-2" };
        throw problem;
      });
      const out = await search(user);
      expect(typeof out.error, problem.name).toBe("string");
      expect(String(out.error).trim().length).toBeGreaterThan(0);
      expect(JSON.stringify(out)).not.toContain(FAKE_KEY);
      vi.unstubAllGlobals();
    }
    expect(await rowCount(user)).toBe(0);
  });

  it("CA-8: un error no cambia nada de lo que ya había (estado, correo y datos de la repetida)", async () => {
    const user = await newUser();
    const sent = await plant(user, "Enviada", 4.4, { status: "enviada", sent_at: "2026-12-10T10:00:00.000Z", email_subject: "Asunto", email_body: "Mensaje" });
    stubGoogle(() => googleError(403, "Places API (New) has not been used in project 1 before or it is disabled."));
    const out = await search(user);
    expect(out).toHaveProperty("error");
    expect(await row(user, sent.id)).toEqual(sent);
    expect(await rowCount(user)).toBe(1);
  });
});

// ─── CA-9: ver_empresas ─────────────────────────────────────────

describe("ver_empresas (CA-9)", () => {
  /** 12 pendientes (Pend 01 a Pend 12, a 2, 4, 6… km, sembradas en desorden), una enviada y una descartada más cercanas que todas. */
  async function seedTwelve(user: TestUser) {
    const order = [7, 2, 11, 5, 12, 1, 9, 4, 10, 3, 8, 6];
    const pending: Record<string, Row> = {};
    for (const n of order) pending[n] = await plant(user, `Pend ${String(n).padStart(2, "0")}`, n * 2);
    const sent = await plant(user, "Ya enviada", 0.5, { status: "enviada", sent_at: new Date().toISOString() });
    const discarded = await plant(user, "Descartada", 0.7, { status: "descartada" });
    return { pending, sent, discarded };
  }
  const names = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `Pend ${String(from + i).padStart(2, "0")}`);

  it("CA-9: devuelve las 10 pendientes más cercanas por distancia, sin la enviada ni la descartada; marcar la primera como enviada mete la siguiente", async () => {
    const user = await newUser();
    const { pending, sent, discarded } = await seedTwelve(user);

    const first = await call(user, "ver_empresas");
    expect(first.error, JSON.stringify(first)).toBeUndefined();
    const list = listed(first);
    expect(list.map((c) => c.nombre)).toEqual(names(10));
    expect(list.map((c) => c.distancia_km)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    expect(list.map((c) => c.id)).not.toContain(sent.id);
    expect(list.map((c) => c.id)).not.toContain(discarded.id);
    expect(JSON.stringify(first)).not.toContain("Ya enviada");
    expect(JSON.stringify(first)).not.toContain("Descartada");

    expect(await runAsUser(user.email, () => setCompanyStatus(pending[1].id, "enviada"))).toBeUndefined();

    const second = listed(await call(user, "ver_empresas"));
    expect(second.map((c) => c.nombre), "la undécima ocupa su lugar").toEqual(names(10, 2));
    expect(second.map((c) => c.id)).not.toContain(pending[1].id);
  });

  it("CA-9: cada empresa trae id, nombre, dirección, distancia, web, teléfono, tiene_correo y para (y no el texto del correo)", async () => {
    const user = await newUser();
    const saved = await plant(user, "Tecnova", 12.4, { address: "Calle Real 5, Córdoba", website: "https://tecnova.example.com", phone: "957 11 22 33" });

    const out = await call(user, "ver_empresas");
    const [item] = listed(out);
    expect(item).toMatchObject({ id: saved.id, nombre: "Tecnova", direccion: "Calle Real 5, Córdoba", distancia_km: 12.4, web: "https://tecnova.example.com", telefono: "957 11 22 33", tiene_correo: false });
    expect(Object.keys(item)).toEqual(expect.arrayContaining(["id", "nombre", "direccion", "distancia_km", "web", "telefono", "tiene_correo", "para"]));
    for (const key of ["asunto", "mensaje", "email_body", "email_subject"]) expect(Object.keys(item), key).not.toContain(key);
  });

  it("CA-9: tiene_correo y para reflejan lo guardado (con dirección, sin dirección y sin correo)", async () => {
    const user = await newUser();
    const { pending } = await seedTwelve(user);
    const at = new Date().toISOString();
    await user.db.from("job_companies").update({ email_to: "rrhh@tres.example.com", email_subject: "Asunto 3", email_body: "TEXTO-PRIVADO-DEL-CORREO", email_at: at }).eq("id", pending[3].id);
    await user.db.from("job_companies").update({ email_subject: "Asunto 5", email_body: "Otro texto", email_at: at }).eq("id", pending[5].id);

    const out = await call(user, "ver_empresas");
    const list = listed(out);
    const byName = (n: number) => list.find((c) => c.nombre === `Pend ${String(n).padStart(2, "0")}`)!;
    expect(byName(3)).toMatchObject({ tiene_correo: true, para: "rrhh@tres.example.com" });
    expect(byName(5).tiene_correo).toBe(true);
    expect(byName(5).para, "sin dirección").toBeFalsy();
    for (const n of [1, 2, 4, 6, 7, 8, 9, 10]) {
      expect(byName(n).tiene_correo, `Pend ${n}`).toBe(false);
      expect(byName(n).para, `Pend ${n}`).toBeFalsy();
    }
    expect(JSON.stringify(out), "la lista no lleva el texto del correo").not.toContain("TEXTO-PRIVADO-DEL-CORREO");
  });

  it("CA-9: a igualdad de distancia desempata por nombre", async () => {
    const user = await newUser();
    await plant(user, "Zeta Soft", 5);
    await plant(user, "Alfa Web", 5);
    await plant(user, "Mega Data", 5);
    expect(listed(await call(user, "ver_empresas")).map((c) => c.nombre)).toEqual(["Alfa Web", "Mega Data", "Zeta Soft"]);
  });

  it("CA-9: sin empresas devuelve una lista vacía; y dice si hay CV subido (cv_subido)", async () => {
    const user = await newUser();
    const empty = await call(user, "ver_empresas");
    expect(listed(empty)).toEqual([]);
    expect(empty.cv_subido).toBe(false);
    await withResume(user);
    expect((await call(user, "ver_empresas")).cv_subido).toBe(true);
  });

  it("CA-9: solo ve las empresas de su usuario", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await plant(a, "Solo de A", 3);
    const seenByB = await call(b, "ver_empresas");
    expect(listed(seenByB)).toEqual([]);
    expect(JSON.stringify(seenByB)).not.toContain("Solo de A");
  });
});

// ─── CA-10: guardar_correos_empresas ────────────────────────────

describe("guardar_correos_empresas (CA-10)", () => {
  /** Un usuario con 3 empresas pendientes. */
  async function withThree() {
    const user = await newUser();
    const [a, b, c] = [await plant(user, "Alfa", 3), await plant(user, "Beta", 6), await plant(user, "Gamma", 9)];
    return { user, a, b, c };
  }
  const mail = (id: string, n: number, fields: Record<string, unknown> = {}) => ({ id, asunto: `Asunto ${n}`, mensaje: `Mensaje ${n} para la empresa. Adjunto mi CV.`, ...fields });

  it("CA-10: guarda 2 correos válidos (asunto, mensaje, para y email_at), no toca la tercera y avisa al móvil una sola vez", async () => {
    const { user, a, b, c } = await withThree();
    const noticesBefore = (await notices(user)).length;

    const out = await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 1, { para: "rrhh@alfa.example.com" }), mail(b.id, 2)] });
    expect(out.error, JSON.stringify(out)).toBeUndefined();

    const [savedA, savedB, savedC] = [(await row(user, a.id))!, (await row(user, b.id))!, (await row(user, c.id))!];
    expect(savedA).toMatchObject({ email_to: "rrhh@alfa.example.com", email_subject: "Asunto 1", email_body: "Mensaje 1 para la empresa. Adjunto mi CV." });
    expect(savedB).toMatchObject({ email_to: null, email_subject: "Asunto 2", email_body: "Mensaje 2 para la empresa. Adjunto mi CV." });
    expect(savedA.email_at).not.toBeNull();
    expect(savedB.email_at).not.toBeNull();
    expect(Date.now() - Date.parse(savedA.email_at!)).toBeLessThan(120_000);
    expect(savedC).toMatchObject({ email_to: null, email_subject: null, email_body: null, email_at: null });
    // No cambia el estado ni borra nada.
    expect([savedA.status, savedB.status, savedC.status]).toEqual(["pendiente", "pendiente", "pendiente"]);
    expect(await rowCount(user)).toBe(3);

    // Un solo aviso para las dos, con enlace a la pestaña.
    const sent = (await notices(user)).slice(noticesBefore);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "claude", url: "/empleo/empresas" });
    expect(JSON.stringify(sent[0])).toContain("Correos para 2 empresas");
  });

  it("CA-10: un solo correo avisa con «Correos para 1 empresa(s)» en singular o plural, sin «undefined» ni «NaN»", async () => {
    const { user, a } = await withThree();
    const noticesBefore = (await notices(user)).length;
    await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 1)] });
    const sent = (await notices(user)).slice(noticesBefore);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).toMatch(/Correos? para 1 empresa/);
    expect(JSON.stringify(sent[0])).not.toMatch(/undefined|NaN/);
  });

  it("CA-10: con un mensaje de 3 001 letras en el segundo da {error} con su posición y no guarda ninguno (ni el primero) ni avisa", async () => {
    const { user, a, b, c } = await withThree();
    const noticesBefore = (await notices(user)).length;

    const message = await failure(user, "guardar_correos_empresas", { correos: [mail(a.id, 1), mail(b.id, 2, { mensaje: "a".repeat(3001) }), mail(c.id, 3)] });
    expect(message).toMatch(/Correo 2/);
    for (const saved of [a, b, c]) expect(await row(user, saved.id), saved.name).toEqual(saved);
    expect((await notices(user)).length, "un error no avisa").toBe(noticesBefore);
  });

  it("CA-10: otros correos inválidos (asunto de 201, dirección sin «@» o con varias, vacíos, 0 y 11 correos) dan {error} y no guardan nada", async () => {
    const { user, a, b } = await withThree();
    const extra = Array.from({ length: 9 }, (_, i) => mail(randomUUID(), i));
    const bad: Array<Record<string, unknown>[]> = [
      [mail(a.id, 1), mail(b.id, 2, { asunto: "a".repeat(201) })],
      [mail(a.id, 1, { para: "sin-arroba" })],
      [mail(a.id, 1, { para: "a@acme.com, b@acme.com" })],
      [mail(a.id, 1, { asunto: "   " })],
      [mail(a.id, 1, { mensaje: "" })],
      [],
      [mail(a.id, 1), mail(b.id, 2), ...extra], // 11
      [mail(a.id, 1), mail(a.id, 2)], // la misma id repetida
      [mail("123", 1)], // id que no es uuid
    ];
    for (const correos of bad) await failure(user, "guardar_correos_empresas", { correos });
    expect(await row(user, a.id)).toEqual(a);
    expect(await row(user, b.id)).toEqual(b);
    expect((await notices(user)).length).toBe(0);
  });

  it("CA-10: los límites exactos valen (asunto de 200, mensaje de 3 000, dirección de 200 y 10 correos a la vez)", async () => {
    const user = await newUser();
    const ten = await Promise.all(Array.from({ length: 10 }, (_, i) => plant(user, `Empresa ${i}`, i + 1)));
    const address = `${"a".repeat(200 - "@acme.com".length)}@acme.com`;

    const out = await call(user, "guardar_correos_empresas", {
      correos: ten.map((company, i) => (i === 0 ? { id: company.id, asunto: "a".repeat(200), mensaje: "b".repeat(3000), para: address } : mail(company.id, i))),
    });
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    expect(await row(user, ten[0].id)).toMatchObject({ email_subject: "a".repeat(200), email_body: "b".repeat(3000), email_to: address });
    for (const company of ten) expect((await row(user, company.id))!.email_subject, company.name).not.toBeNull();
    expect((await notices(user)).filter((n) => /Correos para 10 empresas/.test(JSON.stringify(n)))).toHaveLength(1);
  });

  it("CA-10: con una id ajena da «Empresa no encontrada» sin tocar nada (ni la propia de la misma llamada) ni avisar", async () => {
    const { user, a } = await withThree();
    const other = await newUser();
    const theirs = await plant(other, "De otro", 2);
    const noticesBefore = { user: (await notices(user)).length, other: (await notices(other)).length };

    expect(await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 1), mail(theirs.id, 2)] })).toEqual(NOT_FOUND);
    expect(await call(user, "guardar_correos_empresas", { correos: [mail(theirs.id, 2)] })).toEqual(NOT_FOUND);
    expect(await call(user, "guardar_correos_empresas", { correos: [mail(randomUUID(), 3)] }), "una id que no existe").toEqual(NOT_FOUND);

    expect(await row(user, a.id)).toEqual(a);
    expect(await row(other, theirs.id)).toEqual(theirs);
    expect({ user: (await notices(user)).length, other: (await notices(other)).length }).toEqual(noticesBefore);
  });

  it("CA-10: el segundo envío sustituye al primero (asunto, mensaje y email_at), conserva la dirección si no llega y avisa en cada llamada", async () => {
    const { user, a } = await withThree();
    const noticesBefore = (await notices(user)).length;

    await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 1, { para: "rrhh@alfa.example.com" })] });
    const first = (await row(user, a.id))!;

    const second = await call(user, "guardar_correos_empresas", { correos: [{ id: a.id, asunto: "Segundo asunto", mensaje: "Segundo mensaje" }] });
    expect(second.error, JSON.stringify(second)).toBeUndefined();
    const replaced = (await row(user, a.id))!;
    expect(replaced).toMatchObject({ email_subject: "Segundo asunto", email_body: "Segundo mensaje", email_to: "rrhh@alfa.example.com" });
    expect(Date.parse(replaced.email_at!)).toBeGreaterThanOrEqual(Date.parse(first.email_at!));
    expect((await notices(user)).length, "un aviso por llamada").toBe(noticesBefore + 2);

    // Con dirección nueva, la sustituye.
    await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 3, { para: "otra@alfa.example.com" })] });
    expect((await row(user, a.id))!.email_to).toBe("otra@alfa.example.com");
    // Con la dirección vacía se conserva la que hay.
    await call(user, "guardar_correos_empresas", { correos: [mail(a.id, 4, { para: "" })] });
    expect(await row(user, a.id)).toMatchObject({ email_to: "otra@alfa.example.com", email_subject: "Asunto 4" });
    expect(await rowCount(user), "no crea otra empresa").toBe(3);
  });

  it("CA-10: no cambia el estado ni borra: una empresa enviada o descartada conserva su estado y su sent_at", async () => {
    const user = await newUser();
    const sent = await plant(user, "Enviada", 2, { status: "enviada", sent_at: "2026-12-10T10:00:00.000Z" });
    const discarded = await plant(user, "Descartada", 3, { status: "descartada" });
    const out = await call(user, "guardar_correos_empresas", { correos: [mail(sent.id, 1), mail(discarded.id, 2)] });
    expect(out.error, JSON.stringify(out)).toBeUndefined();
    expect(await row(user, sent.id)).toMatchObject({ status: "enviada", email_subject: "Asunto 1" });
    expect(Date.parse((await row(user, sent.id))!.sent_at!)).toBe(Date.parse("2026-12-10T10:00:00.000Z"));
    expect(await row(user, discarded.id)).toMatchObject({ status: "descartada", email_subject: "Asunto 2" });
  });
});

// ─── CA-11: el estado lo cambia el usuario ──────────────────────

describe("setCompanyStatus y cuentas separadas (CA-11)", () => {
  const set = (user: TestUser, id: string, status: string) => runAsUser(user.email, () => setCompanyStatus(id, status as "enviada"));
  const nextNames = async (user: TestUser) => listed(await call(user, "ver_empresas")).map((c) => c.nombre);

  it("CA-11: «enviada» pone el estado y sent_at (ahora) y la empresa sale de las siguientes", async () => {
    const user = await newUser();
    const target = await plant(user, "Alfa", 3);
    await plant(user, "Beta", 6);

    expect(await set(user, target.id, "enviada")).toBeUndefined();
    const saved = (await row(user, target.id))!;
    expect(saved.status).toBe("enviada");
    expect(saved.sent_at).not.toBeNull();
    expect(Math.abs(Date.now() - Date.parse(saved.sent_at!))).toBeLessThan(120_000);
    expect(await nextNames(user)).toEqual(["Beta"]);
  });

  it("CA-11: «descartada» la deja fuera de las siguientes", async () => {
    const user = await newUser();
    const target = await plant(user, "Alfa", 3);
    await plant(user, "Beta", 6);

    expect(await set(user, target.id, "descartada")).toBeUndefined();
    expect((await row(user, target.id))!.status).toBe("descartada");
    expect(await nextNames(user)).toEqual(["Beta"]);
  });

  it("CA-11: «volver a pendiente» quita sent_at y la empresa vuelve a las siguientes por su distancia (desde enviada y desde descartada)", async () => {
    const user = await newUser();
    const [alfa, beta] = [await plant(user, "Alfa", 3), await plant(user, "Beta", 6)];
    await plant(user, "Gamma", 9);

    await set(user, alfa.id, "enviada");
    await set(user, beta.id, "descartada");
    expect(await nextNames(user)).toEqual(["Gamma"]);

    expect(await set(user, alfa.id, "pendiente")).toBeUndefined();
    expect(await row(user, alfa.id)).toMatchObject({ status: "pendiente", sent_at: null });
    expect(await set(user, beta.id, "pendiente")).toBeUndefined();
    expect((await row(user, beta.id))!.status).toBe("pendiente");
    expect(await nextNames(user)).toEqual(["Alfa", "Beta", "Gamma"]);
  });

  it("CA-11: marcar y deshacer no pierde el correo guardado", async () => {
    const user = await newUser();
    const target = await plant(user, "Alfa", 3, { email_to: "rrhh@alfa.example.com", email_subject: "Asunto", email_body: "Mensaje", email_at: new Date().toISOString() });
    await set(user, target.id, "enviada");
    await set(user, target.id, "pendiente");
    expect(await row(user, target.id)).toMatchObject({ email_to: "rrhh@alfa.example.com", email_subject: "Asunto", email_body: "Mensaje" });
  });

  it("CA-11: un estado que no existe da {error} y no cambia nada", async () => {
    const user = await newUser();
    const target = await plant(user, "Alfa", 3);
    expect(await set(user, target.id, "borrada")).toEqual({ error: expect.any(String) });
    expect(await row(user, target.id)).toEqual(target);
  });

  it("CA-11: una id que no existe da {error}", async () => {
    const user = await newUser();
    expect(await set(user, randomUUID(), "enviada")).toEqual({ error: expect.any(String) });
  });

  it("CA-11: con la empresa de otro usuario da {error} y no se toca (ni a «enviada», ni a «descartada», ni a «pendiente»)", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const mine = await plant(a, "De A", 3);
    const sent = await plant(a, "Enviada de A", 4, { status: "enviada", sent_at: "2026-12-10T10:00:00.000Z" });

    for (const status of ["enviada", "descartada", "pendiente"]) {
      expect(await set(b, mine.id, status), status).toEqual({ error: expect.any(String) });
    }
    expect(await set(b, sent.id, "pendiente")).toEqual({ error: expect.any(String) });
    expect(await row(a, mine.id)).toEqual(mine);
    expect(await row(a, sent.id)).toEqual(sent);
  });

  it("CA-11: RLS: nadie ve ni toca las empresas de otro", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const mine = await plant(a, "Solo de A", 3);

    expect(await companies(b)).toEqual([]);
    expect(await row(b, mine.id)).toBeNull();
    expect(await rowCount(b)).toBe(0);
    // Ni actualizar ni borrar a mano con su sesión.
    const update = await b.db.from("job_companies").update({ status: "enviada" }).eq("id", mine.id).select("id");
    expect(update.data ?? []).toEqual([]);
    const del = await b.db.from("job_companies").delete().eq("id", mine.id).select("id");
    expect(del.data ?? []).toEqual([]);
    expect(await row(a, mine.id)).toEqual(mine);
  });

  it("CA-11: la pantalla de B no enseña las empresas de A, y las listas de enviadas y descartadas no traen el texto del correo", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const title = `Solo de A ${uid()}`;
    await plant(a, title, 3);
    for (const ver of [undefined, "siguientes", "enviadas", "descartadas"]) {
      expect(JSON.stringify(await runAsUser(b.email, () => getCompaniesScreen(ver))), String(ver)).not.toContain(title);
    }

    const [done, dropped] = [`Enviada ${uid()}`, `Descartada ${uid()}`];
    await plant(a, done, 1, { status: "enviada", sent_at: new Date().toISOString(), email_subject: "Asunto", email_body: "TEXTO-DEL-CORREO-ENVIADO", email_at: new Date().toISOString() });
    await plant(a, dropped, 2, { status: "descartada", email_subject: "Asunto", email_body: "TEXTO-DEL-CORREO-DESCARTADO", email_at: new Date().toISOString() });
    const sentView = JSON.stringify(await runAsUser(a.email, () => getCompaniesScreen("enviadas")));
    expect(sentView).toContain(done);
    expect(sentView).not.toContain("TEXTO-DEL-CORREO-ENVIADO");
    const discardedView = JSON.stringify(await runAsUser(a.email, () => getCompaniesScreen("descartadas")));
    expect(discardedView).toContain(dropped);
    expect(discardedView).not.toContain("TEXTO-DEL-CORREO-DESCARTADO");
    expect(discardedView).not.toContain(done);
  });
});
