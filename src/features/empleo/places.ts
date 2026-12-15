// Empresas cercanas (spec 018): cómo se le pide algo a Google Places (API New, Text Search) y cómo se convierte su respuesta.
// Puro: no hace ninguna llamada ni lee variables de entorno (la clave se recibe como argumento). El `fetch` va en companies.ts.
import { COMPANY_BIAS_M, COMPANY_HOME, COMPANY_MAX_KM, COMPANY_PAGE_SIZE, distanceKm } from "./companies-input";

export const PLACES_URL = "https://places.googleapis.com/v1/places:searchText";

/** Lo único que se pide a Google (y se paga por ello): el resto de campos no se trae. */
export const PLACES_FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.businessStatus",
  "places.googleMapsUri",
  "nextPageToken",
] as const;

/**
 * La petición de una página de una búsqueda, lista para `fetch(url, init)`. La clave va solo en la cabecera `X-Goog-Api-Key`
 * (nunca en la URL ni en el cuerpo). Con `pageToken` pide la página siguiente de esa misma búsqueda.
 */
export function buildSearchRequest(apiKey: string, query: string, pageToken?: string): { url: string; init: RequestInit } {
  const body: Record<string, unknown> = {
    textQuery: query,
    languageCode: "es",
    regionCode: "ES",
    pageSize: COMPANY_PAGE_SIZE,
    locationBias: { circle: { center: { latitude: COMPANY_HOME.lat, longitude: COMPANY_HOME.lng }, radius: COMPANY_BIAS_M } },
  };
  if (pageToken) body.pageToken = pageToken;
  return {
    url: PLACES_URL,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": PLACES_FIELDS.join(","),
      },
      body: JSON.stringify(body),
    },
  };
}

/** Una empresa lista para guardar, con los nombres de las columnas de `job_companies`. */
export type ParsedPlace = {
  place_id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  distance_km: number;
  website: string | null;
  phone: string | null;
  maps_url: string | null;
};

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** Un texto recortado, o null si no es un texto o está vacío. Se corta al límite de la columna para que una fila rara no tumbe el guardado. */
function clip(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Solo http y https: nada de `javascript:`, `data:` ni `ftp:`. Más larga que la columna, se descarta (cortarla la rompería). */
function httpUrl(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > max) return null;
  try {
    const url = new URL(raw);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "" ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Convierte la respuesta de Google en empresas: solo las operativas, con `id`, nombre y coordenadas, a 80 km o menos de
 * Villafranca (con su distancia), y cada `id` una sola vez. La web solo se conserva si es http(s). Una respuesta sin `places`
 * (Google omite el campo si no hay resultados) da una lista vacía.
 */
export function parsePlaces(json: unknown): { places: ParsedPlace[]; nextPageToken: string | null } {
  const root = record(json);
  const raw = root && Array.isArray(root.places) ? root.places : [];
  const token = root && typeof root.nextPageToken === "string" && root.nextPageToken ? root.nextPageToken : null;

  const places: ParsedPlace[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const place = record(item);
    if (!place || place.businessStatus !== "OPERATIONAL") continue;
    const id = clip(place.id, 300);
    const name = clip(record(place.displayName)?.text, 200);
    const location = record(place.location);
    const lat = location?.latitude;
    const lng = location?.longitude;
    // Sin id, sin nombre (la columna es obligatoria) o sin coordenadas, no se puede guardar ni ordenar.
    if (!id || !name || typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    if (seen.has(id)) continue;
    const distance = distanceKm(COMPANY_HOME, { lat, lng });
    if (distance > COMPANY_MAX_KM) continue;
    seen.add(id);
    places.push({
      place_id: id,
      name,
      address: clip(place.formattedAddress, 300),
      lat,
      lng,
      distance_km: distance,
      website: httpUrl(place.websiteUri, 500),
      phone: clip(place.nationalPhoneNumber, 60),
      maps_url: httpUrl(place.googleMapsUri, 500),
    });
  }
  return { places, nextPageToken: token };
}
