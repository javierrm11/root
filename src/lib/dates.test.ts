import { afterAll, describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  countdown,
  daysBetween,
  daysInMonth,
  formatDay,
  formatLongDay,
  formatMonth,
  formatShortDay,
  hoursBetween,
  nowTime,
  periodStart,
  todayISO,
  weekStart,
  weekdayMonday,
} from "./dates";

const originalTz = process.env.TZ;
afterAll(() => {
  process.env.TZ = originalTz;
});

// Las fechas no deben depender de la zona horaria del proceso: Vercel corre en UTC y el PC en Madrid.
describe.each(["UTC", "Europe/Madrid"])("con TZ=%s", (tz) => {
  it("todayISO y nowTime usan Europe/Madrid, también en los cambios de hora (CA-26)", () => {
    process.env.TZ = tz;
    expect(todayISO(new Date("2026-03-28T23:30:00Z"))).toBe("2026-03-29");
    expect(todayISO(new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-25");
    expect(todayISO(new Date("2026-10-25T22:30:00Z"))).toBe("2026-10-25");
    expect(todayISO(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(nowTime(new Date("2026-03-29T01:30:00Z"))).toBe("03:30");
    expect(nowTime(new Date("2026-10-25T01:30:00Z"))).toBe("02:30");
  });

  it("helpers de calendario (CA-27)", () => {
    process.env.TZ = tz;
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(daysInMonth("2028-02-01")).toBe(29);
    expect(daysInMonth("2026-02-01")).toBe(28);
    expect(weekdayMonday("2026-11-29")).toBe(6);
    expect(weekdayMonday("2026-11-30")).toBe(0);
    expect(weekStart("2026-11-29")).toBe("2026-11-23");
  });
});

describe("periodos, horas y cuenta atrás (CA-27)", () => {
  it("periodStart", () => {
    expect(periodStart("2026-11-29", "mes")).toBe("2026-11-01");
    expect(periodStart("2026-11-29", "trimestre")).toBe("2026-10-01");
    expect(periodStart("2026-11-29", "anio")).toBe("2026-01-01");
  });

  it("hoursBetween", () => {
    expect(hoursBetween("09:30", "11:00")).toBe(1.5);
    expect(hoursBetween(null, "11:00")).toBe(0);
    expect(hoursBetween("11:00", "09:30")).toBe(0);
  });

  it("countdown", () => {
    expect(countdown(-1)).toBe("Pasado");
    expect(countdown(0)).toBe("Hoy");
    expect(countdown(1)).toBe("Mañana");
    expect(countdown(15)).toBe("15 d");
  });
});

describe("formatos de fecha en español (CA-28)", () => {
  // Se comprueban por partes: los espacios y abreviaturas dependen de la versión de ICU.
  const day = "2026-11-26"; // jueves

  it("formatDay", () => {
    const text = formatDay(day);
    expect(text.startsWith("jue")).toBe(true);
    expect(text).toContain("26");
    expect(text).toContain("nov");
    expect(text).not.toMatch(/[.,]/);
  });

  it("formatShortDay, formatLongDay y formatMonth", () => {
    expect(formatShortDay(day)).toContain("26");
    expect(formatShortDay(day)).toContain("nov");
    expect(formatShortDay(day)).not.toContain(".");
    expect(formatLongDay(day)).toContain("jueves");
    expect(formatLongDay(day)).toContain("noviembre");
    expect(formatMonth(day)).toBe("noviembre de 2026");
  });
});
