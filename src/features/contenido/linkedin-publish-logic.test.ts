import { describe, expect, it } from "vitest";
import { bulkSchedule, postState, publishAction, publishInstant, scheduleError, UNKNOWN_RESULT, failureReason } from "./linkedin-publish-logic";
import { decryptToken, encryptToken } from "./linkedin-token";

describe("publishInstant (spec 023, CA-1)", () => {
  it.each([
    ["2026-12-15", "09:00", "2026-12-15T08:00:00.000Z"], // invierno (UTC+1)
    ["2026-07-15", "09:00", "2026-07-15T07:00:00.000Z"], // verano (UTC+2)
    ["2027-03-28", "09:00", "2027-03-28T07:00:00.000Z"], // el día que empieza el verano
    ["2027-03-28", "01:30", "2027-03-28T00:30:00.000Z"], // antes del salto de esa noche
    ["2026-10-25", "09:00", "2026-10-25T08:00:00.000Z"], // el día que acaba
    ["2026-12-15", "00:00:00", "2026-12-14T23:00:00.000Z"], // la hora como la devuelve Postgres
  ])("%s %s", (day, time, expected) => {
    expect(publishInstant(day, time).toISOString()).toBe(expected);
  });
});

const NOW = new Date("2026-12-15T10:00:00Z");
const post = (fields: Partial<Parameters<typeof postState>[0]> = {}) => ({
  publish_date: "2026-12-20",
  published_at: null,
  scheduled_at: null,
  claimed_at: null,
  publish_error: null,
  ...fields,
});

describe("estados y botones (CA-2)", () => {
  const future = new Date("2026-12-20T08:00:00Z");
  const past = new Date("2026-12-14T08:00:00Z");

  it.each([
    ["pendiente", post(), future, "programar"],
    ["pendiente", post({ publish_date: "2026-12-15" }), past, "publicar"],
    ["paso", post({ publish_date: "2026-12-14" }), past, "publicar"],
    ["programado", post({ scheduled_at: "2026-12-20T08:00:00Z" }), future, "desprogramar"],
    ["publicando", post({ claimed_at: "2026-12-15T09:55:00Z" }), past, null],
    ["fallo", post({ claimed_at: "2026-12-15T09:00:00Z" }), past, "publicar"],
    ["fallo", post({ publish_error: "Se pasó la hora" }), future, "programar"],
    ["publicado", post({ published_at: "2026-12-15T09:00:00Z", scheduled_at: "2026-12-15T09:00:00Z" }), past, null],
  ] as const)("%s", (state, fields, instant, action) => {
    expect(postState(fields, NOW)).toBe(state);
    expect(publishAction(state, instant, NOW)).toBe(action);
  });

  it("una publicación que se quedó a medias pide mirar el perfil", () => {
    expect(failureReason(post({ claimed_at: "2026-12-15T09:00:00Z" }))).toBe(UNKNOWN_RESULT);
  });
});

describe("programar (CA-5)", () => {
  const instant = new Date("2026-12-20T08:00:00Z");

  it("vale con un permiso que llega hasta después", () => {
    expect(scheduleError("2027-01-30T00:00:00Z", instant, NOW)).toBeNull();
  });
  it.each([
    [null, instant, "Conecta LinkedIn en Ajustes"],
    ["2026-12-01T00:00:00Z", instant, "El permiso de LinkedIn ha caducado: vuelve a conectar en Ajustes"],
    ["2027-01-30T00:00:00Z", new Date("2026-12-14T08:00:00Z"), "Esa hora ya pasó: usa «Publicar ahora»"],
    ["2026-12-18T00:00:00Z", instant, "Vuelve a conectar LinkedIn: el permiso caduca antes de ese día"],
  ])("rechaza %s", (expiresAt, when, message) => {
    expect(scheduleError(expiresAt, when, NOW)).toBe(message);
  });
});

describe("programar todas", () => {
  const list = [
    { ...post({ publish_date: "2026-12-15" }), id: "hora-pasada", publish_time: "08:00" },
    { ...post({ publish_date: "2026-12-14" }), id: "dia-pasado", publish_time: "09:00" },
    { ...post(), id: "libre", publish_time: "09:00" },
    { ...post({ scheduled_at: "2026-12-20T08:00:00Z" }), id: "programado", publish_time: "09:00" },
    { ...post({ published_at: "2026-12-14T08:00:00Z" }), id: "publicado", publish_time: "09:00" },
    { ...post({ claimed_at: "2026-12-15T09:59:00Z" }), id: "publicando", publish_time: "09:00" },
    { ...post({ publish_error: UNKNOWN_RESULT }), id: "fallido", publish_time: "09:00" },
    { ...post({ publish_date: "2027-02-20" }), id: "sin-permiso", publish_time: "09:00" },
  ];

  it("solo entran los pendientes con hora futura y permiso en vigor", () => {
    const { ready, left } = bulkSchedule(list, "2027-01-30T00:00:00Z", NOW);
    expect(ready.map((p) => p.id)).toEqual(["libre"]);
    expect(left).toBe(1);
  });
  it("sin conexión no entra ninguno", () => {
    expect(bulkSchedule(list, null, NOW)).toEqual({ ready: [], left: 2 });
  });
});

describe("token cifrado (CA-3)", () => {
  const stored = encryptToken("AQX-token-secreto", "clave", "usuario-1");

  it("se recupera y no se ve en claro", () => {
    expect(stored).not.toContain("AQX-token-secreto");
    expect(decryptToken(stored, "clave", "usuario-1")).toBe("AQX-token-secreto");
    expect(encryptToken("AQX-token-secreto", "clave", "usuario-1")).not.toBe(stored);
  });
  it("falla con otra clave, otro usuario o tocado", () => {
    expect(() => decryptToken(stored, "otra", "usuario-1")).toThrow();
    expect(() => decryptToken(stored, "clave", "usuario-2")).toThrow();
    const parts = stored.split(".");
    parts[3] = Buffer.from("otro texto").toString("base64url");
    expect(() => decryptToken(parts.join("."), "clave", "usuario-1")).toThrow();
    expect(() => decryptToken("texto-suelto", "clave", "usuario-1")).toThrow();
  });
});
