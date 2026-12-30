import "server-only";
import { WEEKDAYS } from "@/lib/constants";
import { addDays, formatTime, todayISO } from "@/lib/dates";
import { notify } from "@/lib/notify";
import { isOwnerEmail } from "@/lib/supabase/owner";
import { must, requireUser } from "@/lib/supabase/server";
import type { ContentIdea, Video } from "@/lib/types";
import { VideoIdeasInput, VideoScriptInput, fromScenes, titleKey, toScenes } from "./tiktok-input";
import { nextVideoDay, resolveVideoDays, slotDayLabel, videoSlots, type VideoSlot } from "./tiktok-logic";

// Ideas de la víspera y guion de TikTok (spec 025). Las escribe Claude por MCP; elegir la idea es del usuario.

/** Hasta cuándo se pueden proponer ideas por adelantado. */
const MAX_AHEAD = 30;
/** Títulos anteriores que se le enseñan a Claude para que no se repita. */
const PAST_TITLES = 80;

/** Todo lo que hace falta para saber qué vídeo toca. */
export async function loadVideoPlan() {
  const { supabase, email } = await requireUser();
  const today = todayISO();
  const [settings, videos, ideas] = await Promise.all([
    supabase.from("settings").select("tiktok_days").maybeSingle().then(must<{ tiktok_days: number[] | null } | null>),
    supabase.from("videos").select("*").order("created_at", { ascending: false }).then(must<Video[]>),
    supabase.from("content_ideas").select("*").order("created_at", { ascending: false }).then(must<ContentIdea[]>),
  ]);
  const days = resolveVideoDays(settings?.tiktok_days, isOwnerEmail(email));
  return { supabase, today, days, videos, ideas, slots: videoSlots(today, days, videos, ideas) };
}

/** Los vídeos que vienen y cómo van (para Hoy y el cron). */
export async function getVideoSlots() {
  const { today, slots } = await loadVideoPlan();
  return { today, slots };
}

const slotForClaude = (slot: VideoSlot | undefined, today: string) =>
  slot
    ? {
        dia: slot.day,
        cuando: slotDayLabel(slot.day, today),
        estado: slot.state,
        ideas: slot.ideas.map((i) => ({ titulo: i.title, gancho: i.hook, formato: i.format, por_que: i.reason })),
        video: slot.video ? { id: slot.video.id, titulo: slot.video.title, fase: slot.video.stage } : null,
      }
    : null;

/** ver_tiktok: qué vídeo toca, cómo va y lo que ya se ha propuesto o hecho. */
export async function videoPlanForClaude() {
  const { today, days, videos, ideas, slots } = await loadVideoPlan();
  const tomorrow = addDays(today, 1);
  const titles = [...videos.map((v) => v.title), ...ideas.map((i) => i.title)];
  return {
    hoy: today,
    dias_de_video: days.map((d) => WEEKDAYS[d]),
    toca_manana: slots.some((s) => s.day === tomorrow),
    video_de_hoy: slotForClaude(slots.find((s) => s.day === today), today),
    siguiente: slotForClaude(slots.find((s) => s.day > today), today),
    ya_propuestos: [...new Map(titles.map((t) => [titleKey(t), t])).values()].slice(0, PAST_TITLES),
  };
}

/** guardar_ideas_tiktok: las 5 ideas de un día. Con `replace`, las que había pasan a «No elegidas». */
export async function saveVideoIdeas(input: VideoIdeasInput, day?: string, replace = false): Promise<{ error: string } | { dia: string; mensaje: string }> {
  const parsed = VideoIdeasInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase, today, days, videos, ideas } = await loadVideoPlan();

  const target = day ?? nextVideoDay(days, today);
  if (!target) return { error: "No hay días de vídeo elegidos en root (Contenido › Ideas): dime el día" };
  if (target < today || target > addDays(today, MAX_AHEAD)) return { error: `El día debe estar entre hoy y dentro de ${MAX_AHEAD} días` };
  const chosen = videos.find((v) => v.publish_date === target);
  if (chosen) return { error: `El vídeo de ese día ya está elegido: «${chosen.title}»` };
  const current = ideas.filter((i) => i.proposed_for === target && !i.dismissed);
  if (current.length && !replace) return { error: "Ese día ya tiene ideas. Para cambiarlas por otras, usa reemplazar: true" };

  const known = new Set([...videos, ...ideas].map((row) => titleKey(row.title)));
  const repeated = parsed.data.filter((i) => known.has(titleKey(i.titulo)));
  if (repeated.length) return { error: `Ya se propusieron antes: ${repeated.map((i) => `«${i.titulo}»`).join(", ")}. Cámbialas y vuelve a mandar las 5` };

  const { error } = await supabase
    .from("content_ideas")
    .insert(parsed.data.map((i) => ({ title: i.titulo, hook: i.gancho, format: i.formato, reason: i.por_que, proposed_for: target })));
  if (error) return { error: error.message };
  if (current.length) {
    const dismissed = await supabase.from("content_ideas").update({ dismissed: true }).in("id", current.map((i) => i.id));
    if (dismissed.error) return { error: dismissed.error.message };
  }

  const when = slotDayLabel(target, today);
  await notify(supabase, {
    kind: "contenido",
    title: `Elige el vídeo de ${when}`,
    body: parsed.data.map((i) => `· ${i.titulo}`).join("\n"),
    url: "/contenido/ideas",
  });
  return { dia: target, mensaje: `Ideas guardadas para ${when}. El usuario elige una en root (Contenido › Ideas).` };
}

/** ver_video: un vídeo con todo su guion. */
export async function videoForClaude(id: string) {
  const { supabase } = await requireUser();
  const video = await supabase.from("videos").select("*").eq("id", id).maybeSingle().then(must<Video | null>);
  if (!video) return { error: "Vídeo no encontrado" };
  const idea = video.idea_id
    ? await supabase.from("content_ideas").select("reason").eq("id", video.idea_id).maybeSingle().then(must<Pick<ContentIdea, "reason"> | null>)
    : null;
  return {
    id: video.id,
    titulo: video.title,
    formato: video.format,
    fase: video.stage,
    serie: video.series,
    publicar: video.publish_date,
    hora: formatTime(video.publish_time) || null,
    por_que: idea?.reason ?? null,
    notas: video.notes,
    // Lo que se escribió a mano o venía de la idea.
    gancho: video.hook,
    desarrollo: video.body,
    llamada_a_la_accion: video.cta,
    guion: video.scenes?.length
      ? { partes: fromScenes(video.scenes), preparar: video.prep, descripcion: video.caption, hashtags: video.hashtags?.split(/\s+/) ?? [], sonido: video.sound }
      : null,
  };
}

/** guardar_guion_video: sustituye el guion entero. Si el vídeo estaba en «Guion», pasa a «Grabar». */
export async function saveVideoScript(input: VideoScriptInput): Promise<{ error: string } | { id: string; mensaje: string; duracion_s: number }> {
  const parsed = VideoScriptInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, titulo, partes, preparar, descripcion, hashtags, sonido } = parsed.data;
  const { supabase } = await requireUser();
  const video = await supabase.from("videos").select("title, stage").eq("id", id).maybeSingle().then(must<Pick<Video, "title" | "stage"> | null>);
  if (!video) return { error: "Vídeo no encontrado" };
  if (video.stage === "publicado") return { error: "Ese vídeo ya está publicado" };

  const seconds = partes.reduce((total, p) => total + p.segundos, 0);
  const { error } = await supabase
    .from("videos")
    .update({
      scenes: toScenes(partes),
      prep: preparar,
      caption: descripcion,
      hashtags: hashtags.join(" "),
      duration_s: seconds,
      script_at: new Date().toISOString(),
      ...(titulo ? { title: titulo } : {}),
      ...(sonido !== undefined ? { sound: sonido || null } : {}),
      ...(video.stage === "guion" ? { stage: "grabar" } : {}),
    })
    .eq("id", id);
  if (error) return { error: error.message };

  await notify(supabase, {
    kind: "contenido",
    title: "Guion listo para grabar",
    body: `«${titulo ?? video.title}» · ${partes.length} partes · ${seconds} s`,
    url: `/contenido/video/${id}`,
  });
  return { id, mensaje: "Guion guardado en root.", duracion_s: seconds };
}

