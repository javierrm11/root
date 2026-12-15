// Empresas cercanas (spec 018, CA-1 y CA-2): cómo se pide algo a Google Places (Text Search) y cómo se convierte su respuesta.
// Puro: ni red ni servidor. `buildSearchRequest(apiKey, query, pageToken?)` devuelve `{ url, init }` (para `fetch(url, init)`) y
// `parsePlaces(json)` devuelve `{ places, nextPageToken }`, con cada lugar con los nombres de las columnas de `job_companies`:
// `place_id`, `name`, `address`, `lat`, `lng`, `distance_km`, `website`, `phone` y `maps_url`.
import { describe, expect, it } from "vitest";
import { COMPANY_HOME, COMPANY_QUERIES, distanceKm } from "./companies-input";
import { buildSearchRequest, parsePlaces } from "./places";

const KEY = "AIza-FAKE-KEY-123456";

// ─── CA-2: la petición ──────────────────────────────────────────

type Built = { url: string; init: RequestInit };
const headersOf = (init: RequestInit) => {
  const raw = init.headers;
  const entries = raw instanceof Headers ? [...raw.entries()] : Array.isArray(raw) ? raw : Object.entries((raw ?? {}) as Record<string, string>);
  return Object.fromEntries(entries.map(([name, value]) => [name.toLowerCase(), String(value)]));
};
const bodyOf = (init: RequestInit) => JSON.parse(String(init.body)) as Record<string, unknown> & {
  locationBias?: { circle?: { center?: { latitude?: number; longitude?: number }; radius?: number } };
};

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.businessStatus",
  "places.googleMapsUri",
  "nextPageToken",
];

describe("buildSearchRequest (spec 018, CA-2)", () => {
  const query = COMPANY_QUERIES[0];
  const first = () => buildSearchRequest(KEY, query) as Built;
  const withPage = () => buildSearchRequest(KEY, query, "TOKEN-DE-PAGINA-2") as Built;

  it("CA-2: es un POST a places.googleapis.com/v1/places:searchText", () => {
    for (const request of [first(), withPage()]) {
      expect(request.init.method).toBe("POST");
      expect(request.url).toBe("https://places.googleapis.com/v1/places:searchText");
    }
  });

  it("CA-2: la clave va en la cabecera X-Goog-Api-Key y no está ni en la URL ni en el cuerpo", () => {
    for (const request of [first(), withPage()]) {
      expect(headersOf(request.init)["x-goog-api-key"]).toBe(KEY);
      expect(request.url).not.toContain(KEY);
      expect(request.url).not.toMatch(/key=/i);
      expect(String(request.init.body)).not.toContain(KEY);
    }
  });

  it("CA-2: el cuerpo se manda como JSON", () => {
    expect(headersOf(first().init)["content-type"]).toMatch(/application\/json/);
    expect(() => bodyOf(first().init)).not.toThrow();
  });

  it("CA-2: X-Goog-FieldMask pide solo los campos de la spec", () => {
    for (const request of [first(), withPage()]) {
      const mask = headersOf(request.init)["x-goog-fieldmask"];
      expect(mask, "falta X-Goog-FieldMask").toBeTruthy();
      expect(mask.split(",").map((field) => field.trim()).sort()).toEqual([...FIELDS].sort());
    }
  });

  it("CA-2: el cuerpo lleva la búsqueda, 20 resultados por página, español y España", () => {
    const body = bodyOf(first().init);
    expect(body.textQuery).toBe(query);
    expect(body.pageSize).toBe(20);
    expect(body.languageCode).toBe("es");
    expect(body.regionCode).toBe("ES");
  });

  it("CA-2: locationBias es un círculo de 50 000 m alrededor de Villafranca de Córdoba", () => {
    const circle = bodyOf(first().init).locationBias?.circle;
    expect(circle?.radius).toBe(50_000);
    expect(circle?.center?.latitude).toBeCloseTo(COMPANY_HOME.lat, 5);
    expect(circle?.center?.longitude).toBeCloseTo(COMPANY_HOME.lng, 5);
  });

  it("CA-2: sin página no hay pageToken; con página, el cuerpo lleva ese pageToken y sigue siendo la misma búsqueda", () => {
    const body = bodyOf(first().init);
    expect(body.pageToken ?? null, "sin página no hay pageToken").toBeNull();

    const next = bodyOf(withPage().init);
    expect(next.pageToken).toBe("TOKEN-DE-PAGINA-2");
    expect(next.textQuery).toBe(query);
    expect(next.pageSize).toBe(20);
    expect(next.locationBias?.circle?.radius).toBe(50_000);
  });

  it("CA-2: un pageToken vacío cuenta como sin página", () => {
    expect(bodyOf((buildSearchRequest(KEY, query, "") as Built).init).pageToken || null).toBeNull();
  });

  it("CA-2: la clave que se pasa es la que sale (otra clave, otra cabecera)", () => {
    const other = buildSearchRequest("OTRA-CLAVE-999", COMPANY_QUERIES[3]) as Built;
    expect(headersOf(other.init)["x-goog-api-key"]).toBe("OTRA-CLAVE-999");
    expect(bodyOf(other.init).textQuery).toBe(COMPANY_QUERIES[3]);
  });
});

// ─── CA-1: la respuesta ─────────────────────────────────────────

/** Un lugar de la respuesta de Google (con lo que pedimos en el FieldMask). Por defecto, a ~1,1 km de Villafranca. */
function place(id: string | undefined, fields: Record<string, unknown> = {}) {
  return {
    ...(id === undefined ? {} : { id }),
    displayName: { text: `Empresa ${id}`, languageCode: "es" },
    formattedAddress: `Calle Mayor 1, 14000 ${id}`,
    location: { latitude: COMPANY_HOME.lat + 0.01, longitude: COMPANY_HOME.lng },
    websiteUri: `https://${id}.example.com`,
    nationalPhoneNumber: "957 00 00 00",
    businessStatus: "OPERATIONAL",
    googleMapsUri: `https://maps.google.com/?cid=${id}`,
    ...fields,
  };
}
const parse = (places: unknown[], extra: Record<string, unknown> = {}) => parsePlaces({ places, ...extra });
const idsOf = (result: ReturnType<typeof parsePlaces>) => result.places.map((p) => p.place_id);

describe("parsePlaces (spec 018, CA-1)", () => {
  it("CA-1: convierte una empresa operativa con todos sus datos y la distancia a Villafranca con 1 decimal", () => {
    const result = parse([place("ok")]);
    expect(result.places).toHaveLength(1);
    const [company] = result.places;
    expect(company).toMatchObject({
      place_id: "ok",
      name: "Empresa ok",
      address: "Calle Mayor 1, 14000 ok",
      lat: COMPANY_HOME.lat + 0.01,
      lng: COMPANY_HOME.lng,
      website: "https://ok.example.com",
      phone: "957 00 00 00",
      maps_url: "https://maps.google.com/?cid=ok",
    });
    expect(company.distance_km).toBeCloseTo(1.1, 1);
    expect(company.distance_km).toBe(distanceKm(COMPANY_HOME, { lat: company.lat, lng: company.lng }));
    expect(Math.round(company.distance_km * 10) / 10).toBe(company.distance_km);
  });

  it("CA-1: solo quedan las operativas: una cerrada (CLOSED_PERMANENTLY) o cerrada temporalmente se descarta", () => {
    const result = parse([place("abierta"), place("cerrada", { businessStatus: "CLOSED_PERMANENTLY" }), place("temporal", { businessStatus: "CLOSED_TEMPORARILY" })]);
    expect(idsOf(result)).toEqual(["abierta"]);
  });

  it("CA-1: una sin id o sin coordenadas se descarta", () => {
    const result = parse([
      place("buena"),
      place(undefined),
      place("", {}),
      place("sin-location", { location: undefined }),
      place("sin-latitud", { location: { longitude: COMPANY_HOME.lng } }),
      place("sin-longitud", { location: { latitude: COMPANY_HOME.lat } }),
    ]);
    expect(idsOf(result)).toEqual(["buena"]);
  });

  it("CA-1: una a más de 80 km se descarta (79 km vale, 81 km no) y a menos de 80 km se queda", () => {
    const north = (km: number) => ({ latitude: COMPANY_HOME.lat + km / 111.195, longitude: COMPANY_HOME.lng });
    const result = parse([place("cerca", { location: north(79) }), place("lejos", { location: north(81) }), place("madrid", { location: { latitude: 40.4168, longitude: -3.7038 } })]);
    expect(idsOf(result)).toEqual(["cerca"]);
    expect(result.places[0].distance_km).toBeLessThanOrEqual(80);
    expect(result.places[0].distance_km).toBeGreaterThan(78);
  });

  it("CA-1: la web solo se conserva si es http(s): una «javascript:» se quita (la empresa se queda) y una «https» se conserva", () => {
    const result = parse([
      place("js", { websiteUri: "javascript:alert(1)" }),
      place("https", { websiteUri: "https://acme.example.com/contacto" }),
      place("http", { websiteUri: "http://acme.example.org" }),
      place("ftp", { websiteUri: "ftp://acme.example.org" }),
      place("data", { websiteUri: "data:text/html,hola" }),
      place("sin-web", { websiteUri: undefined }),
    ]);
    const byId = Object.fromEntries(result.places.map((p) => [p.place_id, p]));
    expect(Object.keys(byId).sort(), "ninguna empresa se pierde por su web").toEqual(["data", "ftp", "http", "https", "js", "sin-web"]);
    expect(byId.https.website).toBe("https://acme.example.com/contacto");
    expect(byId.http.website).toBe("http://acme.example.org");
    for (const id of ["js", "ftp", "data", "sin-web"]) expect(byId[id].website ?? null, id).toBeNull();
  });

  it("CA-1: las repetidas por id se juntan en una", () => {
    const result = parse([place("a"), place("b"), place("a", { websiteUri: "https://otra.example.com" }), place("a")]);
    expect(idsOf(result).sort()).toEqual(["a", "b"]);
  });

  it("CA-1: la respuesta mezclada deja solo las válidas, con su distancia", () => {
    const result = parse([
      place("operativa"),
      place("cerrada", { businessStatus: "CLOSED_PERMANENTLY" }),
      place(undefined),
      place("sin-coordenadas", { location: undefined }),
      place("lejana", { location: { latitude: 38.5, longitude: -3.0 } }),
      place("web-js", { websiteUri: "javascript:alert(1)" }),
      place("web-https"),
      place("operativa"),
    ]);
    expect(idsOf(result).sort()).toEqual(["operativa", "web-https", "web-js"]);
    for (const company of result.places) expect(company.distance_km).toBeLessThanOrEqual(80);
  });

  it("CA-1: devuelve el nextPageToken de Google, y sin él no hay página siguiente", () => {
    expect(parse([place("a")], { nextPageToken: "SIGUIENTE" }).nextPageToken).toBe("SIGUIENTE");
    expect(parse([place("a")]).nextPageToken ?? null).toBeNull();
  });

  it("CA-1: una respuesta sin «places» (Google lo omite si no hay resultados) da una lista vacía, sin fallar", () => {
    expect(parsePlaces({}).places).toEqual([]);
    expect(parsePlaces({}).nextPageToken ?? null).toBeNull();
    expect(parsePlaces({ places: [] }).places).toEqual([]);
    expect(parsePlaces({ nextPageToken: "X" }).nextPageToken).toBe("X");
  });

  it("CA-1: un teléfono, una dirección o un enlace de Maps que faltan no impiden guardar la empresa", () => {
    const result = parse([place("pelada", { nationalPhoneNumber: undefined, formattedAddress: undefined, googleMapsUri: undefined, websiteUri: undefined })]);
    expect(result.places).toHaveLength(1);
    const [company] = result.places;
    for (const field of ["phone", "address", "maps_url", "website"] as const) expect(company[field] ?? null, field).toBeNull();
  });
});
