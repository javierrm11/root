import { describe, expect, it } from "vitest";
import { IDLE_LIMIT_MS, TIMER_CAP, clampBeat, countsNow, formatDuration, summarizeTime, timerSeconds } from "./time";

describe("sumas (CA-1)", () => {
  // Hoy es lunes 30 nov 2026: la semana empieza hoy.
  const row = (day: string, seconds: number, subject_id = "s1", topic_id: string | null = null) => ({ day, seconds, subject_id, topic_id });
  const summary = summarizeTime(
    [row("2026-11-30", 600, "s1", "t1"), row("2026-11-30", 60, "s2"), row("2026-11-29", 300, "s1", "t1"), row("2026-10-01", 100)],
    "2026-11-30",
  );

  it("hoy, semana y total", () => {
    expect([summary.today, summary.week, summary.total]).toEqual([660, 660, 1060]);
  });

  it("por asignatura y por tema", () => {
    expect(summary.bySubject.get("s1")).toBe(1000);
    expect(summary.bySubject.get("s2")).toBe(60);
    expect(summary.byTopic.get("t1")).toBe(900);
  });

  it("8 semanas desde el lunes, la última es la actual", () => {
    expect(summary.weeks).toHaveLength(8);
    expect(summary.weeks[7]).toEqual({ start: "2026-11-30", seconds: 660 });
    expect(summary.weeks[6]).toEqual({ start: "2026-11-23", seconds: 300 });
  });
});

describe("formato (CA-2)", () => {
  it.each([
    [0, "0 min"],
    [59, "menos de 1 min"],
    [45 * 60, "45 min"],
    [3600, "1 h"],
    [4800, "1 h 20 min"],
  ])("%i s → %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});

describe("cuándo cuenta (CA-5, CA-6, CA-9)", () => {
  const on = { visible: true, idleMs: 0, timerRunning: false };

  it("solo a la vista, sin cronómetro y tocando la app hace menos de 15 min", () => {
    expect(countsNow(on)).toBe(true);
    expect(countsNow({ ...on, visible: false })).toBe(false);
    expect(countsNow({ ...on, timerRunning: true })).toBe(false);
    expect(countsNow({ ...on, idleMs: IDLE_LIMIT_MS })).toBe(false);
  });

  it("recorta los latidos raros", () => {
    expect(clampBeat(30.7)).toBe(30);
    expect(clampBeat(3600)).toBe(60);
    for (const bad of [0, -5, 0.5, Number.NaN, Infinity]) expect(clampBeat(bad)).toBeNull();
  });

  it("el cronómetro tiene tope", () => {
    const start = "2026-11-30T10:00:00Z";
    expect(timerSeconds(start, Date.parse(start) + 90_000)).toBe(90);
    expect(timerSeconds(start, Date.parse(start) + 100 * 3_600_000)).toBe(TIMER_CAP);
    expect(timerSeconds(start, Date.parse(start) - 1000)).toBe(0);
  });
});
