import { describe, expect, it } from "vitest";
import { orderThread, videoTaskDone, type ThreadEntry } from "./thread";

const entry = (key: string, kind: ThreadEntry["kind"], time: string | null = null, extra: Partial<ThreadEntry> = {}): ThreadEntry => ({
  key,
  kind,
  time,
  done: false,
  ...extra,
});

describe("orderThread", () => {
  const day = [
    entry("habito", "habit"),
    entry("gym", "gym"),
    entry("tarde", "agenda", "16:00"),
    entry("boletin", "plan"),
    entry("manana", "agenda", "09:00", { end: "10:00", done: true }),
    entry("repaso", "plan", null, { done: true }),
  ];

  it("pone lo pasado, el plan, lo que queda con hora y al final lo que no tiene hora", () => {
    expect(orderThread(day, "11:00").items.map((e) => e.key)).toEqual(["manana", "repaso", "boletin", "tarde", "gym", "habito"]);
  });

  it("toca ahora la primera tarea del plan sin hacer", () => {
    expect(orderThread(day, "11:00").currentKey).toBe("boletin");
  });

  it("un bloque de la agenda en curso manda sobre el plan", () => {
    const now = [entry("clase", "agenda", "10:00", { end: "11:30" }), entry("boletin", "plan")];
    expect(orderThread(now, "10:15").currentKey).toBe("clase");
    expect(orderThread(now, "11:30").currentKey).toBe("boletin");
  });

  it("sin plan toca lo primero pendiente, y con todo hecho nada", () => {
    expect(orderThread([entry("habito", "habit")], "08:00").currentKey).toBe("habito");
    expect(orderThread([entry("habito", "habit", null, { done: true })], "08:00").currentKey).toBeNull();
  });
});

describe("videoTaskDone", () => {
  it("cada tarea se da por hecha cuando el vídeo pasa esa fase", () => {
    expect(videoTaskDone("record_date", "grabar")).toBe(false);
    expect(videoTaskDone("record_date", "editar")).toBe(true);
    expect(videoTaskDone("edit_date", "editar")).toBe(false);
    expect(videoTaskDone("edit_date", "programado")).toBe(true);
    expect(videoTaskDone("publish_date", "programado")).toBe(false);
    expect(videoTaskDone("publish_date", "publicado")).toBe(true);
  });
});
