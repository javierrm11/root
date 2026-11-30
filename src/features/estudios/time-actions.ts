"use server";

import { invalid, mutate } from "@/lib/actions";
import { todayISO } from "@/lib/dates";
import type { Db } from "@/lib/supabase/server";
import { clampBeat, timerSeconds } from "./time";

/** La asignatura (y el tema, si va) deben ser del usuario: las claves foráneas no pasan por RLS. */
async function checkTarget(supabase: Db, subjectId: string, topicId: string | null) {
  const { data } = topicId
    ? await supabase.from("topics").select("id").eq("id", topicId).eq("subject_id", subjectId).maybeSingle()
    : await supabase.from("subjects").select("id").eq("id", subjectId).maybeSingle();
  return Boolean(data);
}

const runningTimer = (supabase: Db) =>
  supabase.from("study_sessions").select("id, started_at").eq("source", "manual").is("ended_at", null).maybeSingle();

/**
 * Latido de lo automático: suma segundos al registro de esta visita (`sessionId` lo crea el navegador).
 * Con el cronómetro en marcha no suma. No repinta la pantalla.
 */
export async function studyBeat(sessionId: string, subjectId: string, topicId: string | null, seconds: number) {
  return mutate(
    async ({ supabase }) => {
      const add = clampBeat(seconds);
      if (add === null) return;
      if (!(await checkTarget(supabase, subjectId, topicId))) return invalid("Asignatura no encontrada");
      if ((await runningTimer(supabase)).data) return;
      const now = new Date().toISOString();
      const { data: row } = await supabase.from("study_sessions").select("seconds, subject_id").eq("id", sessionId).maybeSingle();
      if (!row) {
        return supabase
          .from("study_sessions")
          .insert({ id: sessionId, subject_id: subjectId, topic_id: topicId, day: todayISO(), seconds: add, source: "auto", ended_at: now });
      }
      if (row.subject_id !== subjectId) return invalid("Registro no válido");
      return supabase.from("study_sessions").update({ seconds: Math.min(86_400, row.seconds + add), ended_at: now }).eq("id", sessionId);
    },
    { refreshRoute: false },
  );
}

/** Cierra el cronómetro en marcha, si lo hay. */
async function closeTimer(supabase: Db) {
  const { data: timer, error } = await runningTimer(supabase);
  if (error) return { error };
  if (!timer) return;
  const now = Date.now();
  return supabase
    .from("study_sessions")
    .update({ seconds: timerSeconds(timer.started_at, now), ended_at: new Date(now).toISOString() })
    .eq("id", timer.id);
}

/** Empieza el cronómetro (si había otro, lo para y lo guarda). */
export async function startTimer(subjectId: string, topicId: string | null) {
  return mutate(async ({ supabase }) => {
    if (!(await checkTarget(supabase, subjectId, topicId))) return invalid("Asignatura no encontrada");
    const closed = await closeTimer(supabase);
    if (closed?.error) return closed;
    return supabase.from("study_sessions").insert({ subject_id: subjectId, topic_id: topicId, day: todayISO(), source: "manual" });
  });
}

export async function stopTimer() {
  return mutate(({ supabase }) => closeTimer(supabase));
}
