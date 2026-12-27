// El «tallo» de Hoy (spec 020): todo lo del día, de cualquier área, en una sola lista. Puro.
import type { VideoStage, VideoTask } from "@/lib/constants";

export type ThreadKind = "plan" | "content" | "agenda" | "gym" | "habit";

export type ThreadEntry = {
  key: string;
  kind: ThreadKind;
  /** "HH:MM", o null si no tiene hora. */
  time: string | null;
  end?: string | null;
  done: boolean;
};

/** Orden de lo que no tiene hora y va al final del día. */
const LOOSE_ORDER: Record<ThreadKind, number> = { plan: 0, content: 1, agenda: 2, gym: 3, habit: 4 };

/**
 * Ordena el día: lo que ya pasó de hora, las tareas del plan (hechas primero), lo que queda por hora y,
 * al final, lo que no tiene hora. `currentKey` es lo que toca ahora: un bloque de la agenda en curso o,
 * si no, la primera tarea del plan sin hacer o, si no, lo primero que quede pendiente.
 */
export function orderThread<T extends ThreadEntry>(entries: T[], now: string): { items: T[]; currentKey: string | null } {
  const plan = entries.filter((e) => e.kind === "plan").sort((a, b) => Number(b.done) - Number(a.done));
  const timed = entries.filter((e) => e.kind !== "plan" && e.time).sort((a, b) => a.time!.localeCompare(b.time!));
  const loose = entries.filter((e) => e.kind !== "plan" && !e.time).sort((a, b) => LOOSE_ORDER[a.kind] - LOOSE_ORDER[b.kind]);
  const items = [...timed.filter((e) => e.time! <= now), ...plan, ...timed.filter((e) => e.time! > now), ...loose];

  const current =
    timed.find((e) => e.kind === "agenda" && !e.done && e.end && e.time! <= now && now < e.end) ??
    plan.find((e) => !e.done) ??
    items.find((e) => !e.done);
  return { items, currentKey: current?.key ?? null };
}

const STAGE_ORDER: VideoStage[] = ["guion", "grabar", "editar", "programado", "publicado"];
/** Fase a partir de la cual cada tarea del vídeo ya está hecha. */
const DONE_FROM: Record<VideoTask, VideoStage> = { record_date: "editar", edit_date: "programado", publish_date: "publicado" };

/** Una tarea de grabar, editar o publicar está hecha cuando el vídeo ya pasó esa fase. */
export function videoTaskDone(task: VideoTask, stage: VideoStage) {
  return STAGE_ORDER.indexOf(stage) >= STAGE_ORDER.indexOf(DONE_FROM[task]);
}
