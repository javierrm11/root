"use server";

import { redirect } from "next/navigation";
import { invalid, mutate, upsert } from "@/lib/actions";
import { VIDEO_FORMATS, VIDEO_STAGES, keysOf, type VideoStage } from "@/lib/constants";
import { oneOf, optInt, optText, text } from "@/lib/form";
import { todayISO, weekdayMonday } from "@/lib/dates";
import { MAX_CAPTION, captionText } from "./tiktok-input";
import { resolveVideoDays } from "./tiktok-logic";

const FORMATS = keysOf(VIDEO_FORMATS);

// ─── Ideas de vídeo ─────────────────────────────────────────────────
export async function saveContentIdea(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe la idea");
    return upsert(supabase, "content_ideas", id, {
      title,
      hook: optText(fd, "hook"),
      format: oneOf(fd, "format", FORMATS, "tutorial"),
      hashtags: optText(fd, "hashtags"),
      notes: optText(fd, "notes"),
    });
  });
}

/** Pasa una idea al pipeline: crea el vídeo en fase Guion con su gancho y formato. */
export async function ideaToVideo(id: string) {
  let videoId: string | null = null;
  const result = await mutate(async ({ supabase }) => {
    const { data: idea, error } = await supabase.from("content_ideas").select("*").eq("id", id).single();
    if (error) return { error };
    const { data, error: insertError } = await supabase
      .from("videos")
      .insert({ idea_id: id, title: idea.title, hook: idea.hook, format: idea.format, hashtags: idea.hashtags, notes: idea.notes })
      .select("id")
      .single();
    if (insertError) return { error: insertError };
    videoId = data.id;
  });
  if (result?.error || !videoId) return result;
  redirect(`/contenido/video/${videoId}`);
}

// ─── Ideas de la víspera (spec 025) ─────────────────────────────────
/** Días de la semana en los que se sube vídeo. */
export async function setVideoDays(fd: FormData) {
  return mutate(({ supabase, userId }) =>
    supabase.from("settings").upsert({ user_id: userId, tiktok_days: resolveVideoDays(fd.getAll("days").map(Number), false) }, { onConflict: "user_id" }),
  );
}

/** Elige una de las ideas propuestas: crea el vídeo para ese día (se graba, edita y publica entonces) y lo abre. */
export async function chooseVideoIdea(id: string) {
  let videoId: string | null = null;
  const result = await mutate(async ({ supabase }) => {
    const { data: idea, error } = await supabase.from("content_ideas").select("*").eq("id", id).single();
    if (error) return { error };
    const day: string | null = idea.proposed_for;
    if (!day || day < todayISO()) return invalid("El día de esa idea ya pasó: usa «Pasar a guion»");
    const [taken, slot] = await Promise.all([
      supabase.from("videos").select("title").eq("publish_date", day).limit(1).maybeSingle(),
      supabase.from("publish_windows").select("start_time").eq("weekday", weekdayMonday(day)).order("start_time").limit(1).maybeSingle(),
    ]);
    if (taken.error) return { error: taken.error };
    if (taken.data) return invalid(`Ese día ya tiene vídeo: «${taken.data.title}»`);
    const { data, error: insertError } = await supabase
      .from("videos")
      .insert({
        idea_id: id,
        title: idea.title,
        hook: idea.hook,
        format: idea.format,
        record_date: day,
        edit_date: day,
        publish_date: day,
        publish_time: slot.data?.start_time ?? null,
      })
      .select("id")
      .single();
    if (insertError) return { error: insertError };
    videoId = data.id;
  });
  if (result?.error || !videoId) return result;
  redirect(`/contenido/video/${videoId}`);
}

/** Deshace la elección: borra el vídeo (con su guion) y vuelven a salir las ideas de ese día. */
export async function unchooseVideo(videoId: string) {
  return mutate(({ supabase }) => supabase.from("videos").delete().eq("id", videoId).in("stage", ["guion", "grabar"]));
}

// ─── Vídeos ─────────────────────────────────────────────────────────
export async function saveVideo(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Ponle un título al vídeo");
    const caption = optText(fd, "caption");
    const hashtags = optText(fd, "hashtags");
    if (captionText(caption, hashtags).length > MAX_CAPTION) return invalid(`La descripción con los hashtags pasa de ${MAX_CAPTION} letras`);
    return upsert(supabase, "videos", id, {
      title,
      format: oneOf(fd, "format", FORMATS, "tutorial"),
      stage: oneOf(fd, "stage", keysOf(VIDEO_STAGES), "guion"),
      series: optText(fd, "series"),
      record_date: optText(fd, "record_date"),
      edit_date: optText(fd, "edit_date"),
      publish_date: optText(fd, "publish_date"),
      publish_time: optText(fd, "publish_time"),
      duration_s: optInt(fd, "duration_s"),
      sound: optText(fd, "sound"),
      caption,
      hashtags,
      // Con el guion por partes de Claude, estos tres no salen en el formulario: no se tocan.
      ...(fd.has("body") ? { hook: optText(fd, "hook"), body: optText(fd, "body"), cta: optText(fd, "cta") } : {}),
      notes: optText(fd, "notes"),
    });
  });
}

export async function setVideoStage(id: string, stage: VideoStage) {
  return mutate(({ supabase }) => supabase.from("videos").update({ stage }).eq("id", id));
}

export async function deleteVideo(id: string) {
  const result = await mutate(({ supabase }) => supabase.from("videos").delete().eq("id", id));
  if (result?.error) return result;
  redirect("/contenido/pipeline");
}

// ─── Ventanas de publicación (las rellena Claude por MCP o se añaden a mano) ────
type WindowInput = { weekday: number; start_time: string; end_time: string; note?: string | null };

/** Guarda las ventanas recomendadas; por defecto sustituye las anteriores. */
export async function replaceWindows(windows: WindowInput[], replace = true) {
  return mutate(async ({ supabase }) => {
    const valid = windows.filter((w) => w.weekday >= 0 && w.weekday <= 6 && w.end_time > w.start_time);
    if (!valid.length) return invalid("Ninguna ventana válida");
    if (replace) {
      const { error } = await supabase.from("publish_windows").delete().gte("weekday", 0);
      if (error) return { error };
    }
    return supabase.from("publish_windows").insert(valid.map((w) => ({ ...w, note: w.note ?? null })));
  });
}

export async function saveWindow(fd: FormData) {
  return mutate(({ supabase }) => {
    const weekday = optInt(fd, "weekday");
    const start = text(fd, "start_time");
    const end = text(fd, "end_time");
    if (weekday === null || weekday < 0 || weekday > 6 || !start || !end || end <= start) return invalid("Elige día y una franja válida");
    return supabase.from("publish_windows").insert({ weekday, start_time: start, end_time: end, note: optText(fd, "note") });
  });
}
