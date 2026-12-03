// Reglas de estudio, puras y sin dependencias de servidor.
import type { ExerciseStatus, FileStatus, Tone } from "@/lib/constants";
import { addDays, daysBetween, formatDay } from "@/lib/dates";

export const MAX_MASTERY = 5;

// Supuestos para recomendar cuándo empezar a estudiar un examen.
const HOURS_PER_MASTERY_LEVEL = 1.5; // horas para subir un nivel de dominio en un tema
const STUDY_HOURS_PER_DAY = 2;
const REVIEW_DAYS = 2; // días finales reservados para repasar

/** % de dominio de una asignatura a partir del dominio (0–5) de sus temas. */
export function masteryPct(masteries: number[]) {
  if (!masteries.length) return 0;
  const total = masteries.reduce((sum, m) => sum + m, 0);
  return Math.round((total / (masteries.length * MAX_MASTERY)) * 100);
}

/** Estado de un tema para priorizar: qué atacar primero. */
export function topicStatus(mastery: number, hasFiles: boolean): { label: string; tone: Tone } {
  if (mastery >= 4) return { label: "Dominado", tone: "gym" };
  if (mastery >= 2) return { label: "Repasar", tone: "work" };
  if (!hasFiles && mastery === 0) return { label: "Sin empezar", tone: "mut" };
  return { label: "Prioridad", tone: "acc" };
}

/** Días de estudio necesarios según lo que falta por dominar. */
export function studyDaysNeeded(masteries: number[]) {
  const hours = masteries.reduce((sum, m) => sum + (MAX_MASTERY - m) * HOURS_PER_MASTERY_LEVEL, 0);
  if (hours === 0) return 0;
  return Math.ceil(hours / STUDY_HOURS_PER_DAY) + REVIEW_DAYS;
}

/** Consejo de cuándo empezar a preparar un examen. */
export function startAdvice(today: string, examDate: string, masteries: number[]) {
  if (!masteries.length) return "Añade los temas para calcular cuándo empezar";
  const needed = studyDaysNeeded(masteries);
  if (needed === 0) return "Lo tienes dominado: solo repasa";
  const start = addDays(examDate, -needed);
  const margin = daysBetween(today, start);
  if (margin > 0) return `Empieza antes del ${formatDay(start)} · ${needed} días de estudio`;
  if (margin === 0) return `Empieza hoy · ${needed} días de estudio`;
  return `Vas con retraso: necesitas ${needed} días y quedan ${Math.max(0, daysBetween(today, examDate))}`;
}

/** Cuanto más alto, más urgente estudiar ese tema hoy. */
export function priorityScore(mastery: number, daysToExam: number) {
  return (MAX_MASTERY - mastery) / Math.max(1, daysToExam);
}

/** Archivos de los que se puede sacar texto para Claude: PDF e imágenes. */
export const isReadable = (mime: string | null) => mime === "application/pdf" || Boolean(mime?.startsWith("image/"));

/** Siguiente estado de un boletín al tocar su etiqueta. */
export const NEXT_FILE_STATUS: Record<FileStatus, FileStatus> = {
  pendiente: "en_curso",
  en_curso: "hecho",
  hecho: "pendiente",
};

// ─── Práctica por tipos de ejercicio ────────────────────────────────

/** Aciertos necesarios en una tanda para dar un tipo de ejercicio por dominado. */
export const PASS_RATIO = 0.8;

export const passed = (correct: number, total: number) => total > 0 && correct / total >= PASS_RATIO;

/** Dominio del tema (0–5) que sugieren sus tipos de ejercicio dominados. */
export function suggestedMastery(statuses: ExerciseStatus[]) {
  if (!statuses.length) return null;
  return Math.round((statuses.filter((s) => s === "dominado").length / statuses.length) * MAX_MASTERY);
}

// ─── Dominio automático y temas del examen (spec 010) ──────────────
// STUB del paso de tests: solo las firmas del plan («Contratos para los tests»). Lanzan hasta que se implementen (T2).

/** Señales de un tema para calcular su dominio. */
export type MasterySignals = {
  /** Tipos de ejercicio del tema, con su última tanda terminada (o null). */
  types: Array<{ status: ExerciseStatus; lastSet: { correct: number; total: number } | null }>;
  contents: { done: number; total: number };
  /** Estado de cada boletín del tema. */
  files: FileStatus[];
};

/** Desglose del dominio calculado: solo lleva las señales que existen. */
export type MasteryBreakdown = {
  types?: { dominated: number; total: number };
  sets?: number; // 0–1, media por tipo
  contents?: { done: number; total: number };
  files?: { done: number; inProgress: number; total: number };
};

const notImplemented = (name: string) => (): never => {
  throw new Error(`sin implementar: ${name}`);
};

export const computeMastery: (signals: MasterySignals) => { value: number; breakdown: MasteryBreakdown } =
  notImplemented("computeMastery");

export const masteryBreakdownLabel: (breakdown: MasteryBreakdown) => string = notImplemented("masteryBreakdownLabel");

export const examTopics: <T extends { id: string; subject_id: string }>(
  exam: { subject_id: string; topic_ids: string[] },
  topics: T[],
) => { topics: T[]; all: boolean } = notImplemented("examTopics");

/** Siguiente tipo por practicar del tema (en orden), sin contar el actual. */
export function nextExerciseType<T extends { id: string; status: ExerciseStatus }>(types: T[], currentId: string) {
  const index = types.findIndex((t) => t.id === currentId);
  const ordered = [...types.slice(index + 1), ...types.slice(0, Math.max(0, index))];
  return ordered.find((t) => t.status !== "dominado") ?? null;
}

// ─── Plan de exámenes ───────────────────────────────────────────────

/** Días que se reparten las tareas atrasadas de una asignatura sin examen. */
const RESCHEDULE_WINDOW = 7;

/**
 * Reparte las tareas atrasadas entre hoy y el día antes del examen de su asignatura
 * (o la próxima semana si no hay examen), poniendo cada una en el día con menos carga.
 */
export function rescheduleOverdue(
  overdue: Array<{ id: string; subject_id: string | null; topic_id?: string | null }>,
  load: Map<string, number>,
  examBySubject: Map<string, string>,
  today: string,
  examByTopic?: Map<string, string>,
) {
  // STUB del paso de tests (spec 010): el examen por tema aún no está implementado (T2).
  if (examByTopic?.size) throw new Error("sin implementar: rescheduleOverdue con examByTopic");
  const moves: Array<{ id: string; day: string }> = [];
  for (const task of overdue) {
    const exam = task.subject_id ? examBySubject.get(task.subject_id) : undefined;
    let last = exam ? addDays(exam, -1) : addDays(today, RESCHEDULE_WINDOW - 1);
    if (last < today) last = today;
    let best = today;
    for (let day = today; day <= last; day = addDays(day, 1)) {
      if ((load.get(day) ?? 0) < (load.get(best) ?? 0)) best = day;
    }
    load.set(best, (load.get(best) ?? 0) + 1);
    moves.push({ id: task.id, day: best });
  }
  return moves;
}
