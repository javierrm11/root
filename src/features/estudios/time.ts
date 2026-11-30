// Tiempo de estudio: reglas y sumas, puras (se usan en servidor y en el navegador).
import { addDays, weekStart } from "@/lib/dates";
import { sum } from "@/lib/collections";

/** Cada cuántos segundos manda el navegador lo que lleva. */
export const BEAT_EVERY = 30;
/** Máximo que se acepta de un latido. */
export const MAX_BEAT = 60;
/** Sin tocar la app este tiempo, lo automático deja de contar. */
export const IDLE_LIMIT_MS = 15 * 60_000;
/** Tope de un cronómetro olvidado. */
export const TIMER_CAP = 4 * 3600;
const WEEKS = 8;

/** Segundos válidos de un latido (recortados), o null si no suma nada. */
export function clampBeat(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 1) return null;
  return Math.min(MAX_BEAT, Math.floor(seconds));
}

/** ¿Cuenta ahora mismo lo automático? */
export const countsNow = (state: { visible: boolean; idleMs: number; timerRunning: boolean }) =>
  state.visible && !state.timerRunning && state.idleMs < IDLE_LIMIT_MS;

/** Duración de un cronómetro, con su tope. */
export function timerSeconds(startedAt: string, now: number) {
  return Math.min(TIMER_CAP, Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)));
}

/** "menos de 1 min", "45 min", "1 h", "1 h 20 min". */
export function formatDuration(seconds: number) {
  if (seconds <= 0) return "0 min";
  if (seconds < 60) return "menos de 1 min";
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export type TimeRow = { subject_id: string; topic_id: string | null; day: string; seconds: number };

function totalsBy<K>(rows: TimeRow[], key: (row: TimeRow) => K) {
  const totals = new Map<K, number>();
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? 0) + row.seconds);
  return totals;
}

/** Hoy, esta semana, total, por asignatura y tema, y las últimas 8 semanas (de lunes a domingo). */
export function summarizeTime(rows: TimeRow[], today: string) {
  const thisWeek = weekStart(today);
  const total = (list: TimeRow[]) => sum(list, (r) => r.seconds);
  const byWeek = totalsBy(rows, (r) => weekStart(r.day));
  return {
    today: total(rows.filter((r) => r.day === today)),
    week: total(rows.filter((r) => r.day >= thisWeek && r.day <= today)),
    total: total(rows),
    bySubject: totalsBy(rows, (r) => r.subject_id),
    byTopic: totalsBy(rows, (r) => r.topic_id),
    weeks: Array.from({ length: WEEKS }, (_, i) => {
      const start = addDays(thisWeek, (i - WEEKS + 1) * 7);
      return { start, seconds: byWeek.get(start) ?? 0 };
    }),
  };
}
