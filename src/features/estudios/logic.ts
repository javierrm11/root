// Reglas de estudio, puras y sin dependencias de servidor.
import { GUIDE_METHODS, type ExerciseStatus, type FileStatus, type Tone } from "@/lib/constants";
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

/** Título de una tanda: el suyo (recortado) o «Tanda N». */
export function practiceSetTitle(set: { title: string | null }, number: number): string {
  return set.title?.trim() || `Tanda ${number}`;
}

const REPEAT_SUFFIX = " · otra vez";
const MAX_TITLE = 120;

/** Título de la copia de una tanda: «<título> · otra vez» (120 letras como máximo) o «Tanda N · otra vez». */
export function repeatedTitle(title: string | null, number: number): string {
  const base = practiceSetTitle({ title }, number);
  return base.slice(0, MAX_TITLE - REPEAT_SUFFIX.length).trimEnd() + REPEAT_SUFFIX;
}

export type GuideMethodInfo = { label: string; tone: Tone; note: string | null; source: string | null };

/** Chip, nota y fuente que se enseñan sobre la guía; `null` si la guía no tiene método. */
export function guideMethodInfo(method: string | null, source: string | null): GuideMethodInfo | null {
  if (method !== "profesora" && method !== "claude") return null;
  const { label, tone = "mut" } = GUIDE_METHODS[method];
  const text = source?.trim() || null;
  if (method === "profesora") return { label, tone, note: null, source: text ? `Fuente: ${text}` : null };
  // Con «claude» la fuente es un motivo: se enseña tal cual (DP-P8).
  return { label, tone, note: "No es el método de la profesora: es una forma de resolverlo que propone Claude.", source: text };
}

// ─── Dominio automático y temas del examen (spec 010) ──────────────

/** Peso de cada señal en el dominio calculado (D-029). */
export const MASTERY_WEIGHTS = { types: 3, sets: 3, contents: 2, files: 2 } as const;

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

/**
 * Dominio calculado (0–5): media ponderada de las señales que tiene el tema; las que no tiene
 * no cuentan. Un tipo sin tanda terminada (o con una tanda sin ejercicios) cuenta 0 en las tandas.
 */
export function computeMastery(signals: MasterySignals): { value: number; breakdown: MasteryBreakdown } {
  const breakdown: MasteryBreakdown = {};
  let score = 0;
  let weight = 0;
  const add = (value: number, w: number) => {
    score += value * w;
    weight += w;
  };

  const { types, contents, files } = signals;
  if (types.length) {
    const dominated = types.filter((t) => t.status === "dominado").length;
    const sets =
      types.reduce((sum, t) => sum + (t.lastSet && t.lastSet.total > 0 ? t.lastSet.correct / t.lastSet.total : 0), 0) /
      types.length;
    breakdown.types = { dominated, total: types.length };
    breakdown.sets = sets;
    add(dominated / types.length, MASTERY_WEIGHTS.types);
    add(sets, MASTERY_WEIGHTS.sets);
  }
  if (contents.total > 0) {
    breakdown.contents = { done: contents.done, total: contents.total };
    add(contents.done / contents.total, MASTERY_WEIGHTS.contents);
  }
  if (files.length) {
    const done = files.filter((f) => f === "hecho").length;
    const inProgress = files.filter((f) => f === "en_curso").length;
    breakdown.files = { done, inProgress, total: files.length };
    add((done + inProgress / 2) / files.length, MASTERY_WEIGHTS.files);
  }

  const value = weight ? Math.round((MAX_MASTERY * score) / weight) : 0;
  return { value, breakdown };
}

/** Dominio que usa la app: el fijado a mano o, en automático, el calculado. */
export function effectiveMastery(topic: { mastery: number; mastery_manual: boolean }, computed: number) {
  return topic.mastery_manual ? topic.mastery : computed;
}

/** El desglose en una línea: «2/4 tipos · tandas 65 % · 3/5 contenidos · 1/2 boletines». */
export function masteryBreakdownLabel(breakdown: MasteryBreakdown) {
  const { types, sets, contents, files } = breakdown;
  return [
    types && `${types.dominated}/${types.total} tipos`,
    sets !== undefined && `tandas ${Math.round(sets * 100)} %`,
    contents && `${contents.done}/${contents.total} contenidos`,
    files && `${files.done}/${files.total} boletines`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Temas de un examen: los marcados que existen y son de su asignatura, en el orden de `topics`.
 * Si no queda ninguno, todos los de la asignatura (`all: true`).
 */
export function examTopics<T extends { id: string; subject_id: string }>(
  exam: { subject_id: string; topic_ids: string[] },
  topics: T[],
): { topics: T[]; all: boolean } {
  const ofSubject = topics.filter((t) => t.subject_id === exam.subject_id);
  const marked = new Set(exam.topic_ids);
  const chosen = ofSubject.filter((t) => marked.has(t.id));
  return chosen.length ? { topics: chosen, all: false } : { topics: ofSubject, all: true };
}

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
 * Reparte las tareas atrasadas entre hoy y el día antes de su examen, poniendo cada una en el día
 * con menos carga. Su examen es el más cercano que incluye su tema (`examByTopic`); si no tiene tema
 * o su tema no está en ningún examen, el de su asignatura; y si tampoco hay, la próxima semana.
 */
export function rescheduleOverdue(
  overdue: Array<{ id: string; subject_id: string | null; topic_id?: string | null }>,
  load: Map<string, number>,
  examBySubject: Map<string, string>,
  today: string,
  examByTopic: Map<string, string> = new Map(),
) {
  const moves: Array<{ id: string; day: string }> = [];
  for (const task of overdue) {
    const exam =
      (task.topic_id ? examByTopic.get(task.topic_id) : undefined) ??
      (task.subject_id ? examBySubject.get(task.subject_id) : undefined);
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

// ─── Modo examen (spec 019) ─────────────────────────────────────────

/** Nota mínima (sobre 10) de un examen corregido para dar el tipo por dominado. */
export const EXAM_PASS_SCORE = 8;

/** Nota válida (0 a 10) redondeada a 1 decimal, o null si no hay o está fuera de rango. */
export function examScore(score: number | null | undefined): number | null {
  if (score === null || score === undefined || !Number.isFinite(score) || score < 0 || score > 10) return null;
  return Math.round(score * 10) / 10;
}

/** Si la nota de un examen basta para dominar el tipo. */
export function examPassed(score: number | null | undefined): boolean {
  const value = examScore(score);
  return value !== null && value >= EXAM_PASS_SCORE;
}

/** Ratio (0 a 1) que aporta un examen corregido a las señales de dominio; null si no tiene nota. */
export function examRatio(score: number | null | undefined): number | null {
  const value = examScore(score);
  return value === null ? null : value / 10;
}

/** La nota de un examen para mostrarla: «7,5/10» (coma decimal); null si no hay nota válida. */
export function examScoreLabel(score: number | null | undefined): string | null {
  const value = examScore(score);
  return value === null ? null : `${String(value).replace(".", ",")}/10`;
}

export type ExamClock = { restanteMs: number; texto: string; acabado: boolean };

/** Cuenta atrás de un examen; null sin cronómetro (0 minutos). `inicio` y `ahora` en milisegundos. */
export function examClock(inicio: number, minutos: number, ahora: number): ExamClock | null {
  if (!(minutos > 0)) return null;
  const restanteMs = Math.max(0, inicio + minutos * 60_000 - ahora);
  const total = Math.ceil(restanteMs / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  const texto = h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
  return { restanteMs, texto, acabado: restanteMs === 0 };
}
