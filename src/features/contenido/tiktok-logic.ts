// Qué día toca vídeo de TikTok y cómo va (spec 025). Puro.
import { addDays, capitalize, daysBetween, formatLongDay, weekdayMonday } from "@/lib/dates";
import type { ContentIdea, Video, VideoScene } from "@/lib/types";

/** Lunes, miércoles y viernes: los días de partida del dueño. */
export const DEFAULT_VIDEO_DAYS = [0, 2, 4];

/** Días guardados, limpios; sin elegir (null), los de partida para el dueño y ninguno para los demás. */
export function resolveVideoDays(saved: number[] | null | undefined, owner: boolean): number[] {
  if (!saved) return owner ? DEFAULT_VIDEO_DAYS : [];
  return [...new Set(saved)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
}

/** Primer día de vídeo posterior a `after` (null si no hay ningún día elegido). */
export function nextVideoDay(days: number[], after: string): string | null {
  for (let i = 1; i <= 7; i++) {
    const day = addDays(after, i);
    if (days.includes(weekdayMonday(day))) return day;
  }
  return null;
}

type SlotVideo = Pick<Video, "id" | "title" | "publish_date" | "stage" | "scenes" | "idea_id">;
type SlotIdea = Pick<ContentIdea, "id" | "proposed_for" | "dismissed">;
export type SlotState = "sin_ideas" | "elegir" | "sin_guion" | "listo";
export type VideoSlot<V = Video, I = ContentIdea> = { day: string; state: SlotState; ideas: I[]; video: V | null };

/** Un vídeo tiene guion si Claude lo ha escrito o si ya pasó de esa fase. */
const hasScript = (video: Pick<Video, "scenes" | "stage">) => Boolean(video.scenes?.length) || video.stage !== "guion";

/**
 * Los vídeos que vienen: hoy si toca, el siguiente día de vídeo y cualquier otro día con ideas propuestas.
 * Un día con un vídeo que se publica entonces ya está elegido, aunque se creara a mano.
 */
export function videoSlots<V extends SlotVideo, I extends SlotIdea>(today: string, days: number[], videos: V[], ideas: I[]): VideoSlot<V, I>[] {
  const active = ideas.filter((i) => i.proposed_for && i.proposed_for >= today && !i.dismissed);
  const dates = new Set(active.map((i) => i.proposed_for!));
  if (days.includes(weekdayMonday(today))) dates.add(today);
  const next = nextVideoDay(days, today);
  if (next) dates.add(next);

  return [...dates].sort().map((day) => {
    const video = videos.find((v) => v.publish_date === day) ?? null;
    const proposed = active.filter((i) => i.proposed_for === day);
    const state: SlotState = video ? (hasScript(video) ? "listo" : "sin_guion") : proposed.length ? "elegir" : "sin_ideas";
    return { day, state, video, ideas: video ? [] : proposed };
  });
}

/** «hoy», «mañana» o «el miércoles, 6 de enero». */
export function slotDayLabel(day: string, today: string) {
  const days = daysBetween(today, day);
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `el ${formatLongDay(day)}`;
}

/** Lo que falta por hacer con el vídeo de un día, para Hoy y los avisos (null si ya está listo). */
export function slotNotice(slot: Pick<VideoSlot<SlotVideo, SlotIdea>, "day" | "state" | "video" | "ideas">, today: string) {
  const when = slotDayLabel(slot.day, today);
  if (slot.state === "sin_ideas") return { title: `${capitalize(when)} toca vídeo de TikTok`, body: "Pídele 5 ideas a Claude y elige una.", url: "/contenido/ideas" };
  if (slot.state === "elegir") return { title: `Elige el vídeo de ${when}`, body: `Tienes ${slot.ideas.length} ideas nuevas esperándote.`, url: "/contenido/ideas" };
  if (slot.state === "sin_guion" && slot.video) {
    return { title: `Falta el guion del vídeo de ${when}`, body: `Pídeselo a Claude: «${slot.video.title}».`, url: `/contenido/video/${slot.video.id}` };
  }
  return null;
}

/** Cada parte del guion con el segundo en el que empieza y termina. */
export function timedScenes(scenes: VideoScene[]) {
  let at = 0;
  return scenes.map((scene) => {
    const from = at;
    at += scene.seconds;
    return { ...scene, from, to: at };
  });
}

/** Reparte las ideas de la pestaña: las del banco y las propuestas que no se eligieron. */
export function splitIdeas<T extends SlotIdea & { video: unknown }>(ideas: T[], slots: Array<{ ideas: Array<{ id: string }> }>) {
  const showing = new Set(slots.flatMap((s) => s.ideas.map((i) => i.id)));
  return {
    bank: ideas.filter((i) => !i.proposed_for),
    unused: ideas.filter((i) => i.proposed_for && !i.video && !showing.has(i.id)),
  };
}
