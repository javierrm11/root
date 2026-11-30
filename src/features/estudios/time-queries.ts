import "server-only";
import { todayISO } from "@/lib/dates";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { StudySession, Subject, Topic } from "@/lib/types";
import { summarizeTime, type TimeRow } from "./time";

const PAGE = 1000;
const RECENT = 15;

/** Todos los registros (Supabase devuelve como mucho 1000 por consulta: se piden por páginas). */
async function allRows(supabase: Db, subjectId?: string) {
  const rows: TimeRow[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from("study_sessions").select("subject_id, topic_id, day, seconds");
    if (subjectId) query = query.eq("subject_id", subjectId);
    const page = await query.order("id").range(from, from + PAGE - 1).then(must<TimeRow[]>);
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

export type RunningTimer = { startedAt: string; subjectId: string; subjectName: string; topicTitle: string | null };

async function findTimer(supabase: Db): Promise<RunningTimer | null> {
  const { data } = await supabase
    .from("study_sessions")
    .select("started_at, subject_id, subjects(name), topics(title)")
    .eq("source", "manual")
    .is("ended_at", null)
    .maybeSingle();
  if (!data) return null;
  return {
    startedAt: data.started_at,
    subjectId: data.subject_id,
    subjectName: (data.subjects as unknown as { name: string } | null)?.name ?? "",
    topicTitle: (data.topics as unknown as { title: string } | null)?.title ?? null,
  };
}

/** Hoy: lo estudiado y el cronómetro, si está en marcha. */
export async function getTimeToday() {
  const { supabase } = await requireUser();
  const today = todayISO();
  const [rows, timer] = await Promise.all([
    supabase.from("study_sessions").select("seconds").eq("day", today).limit(PAGE).then(must<Array<{ seconds: number }>>),
    findTimer(supabase),
  ]);
  return { seconds: rows.reduce((total, r) => total + r.seconds, 0), timer };
}

/** Una asignatura: su tiempo (total, semana, hoy y por tema) y el cronómetro. */
export async function getSubjectTime(subjectId: string) {
  const { supabase } = await requireUser();
  const [rows, timer] = await Promise.all([allRows(supabase, subjectId), findTimer(supabase)]);
  return { ...summarizeTime(rows, todayISO()), timer };
}

/** Pestaña Tiempo (y Claude por MCP): resumen, asignaturas con sus temas y últimos registros. */
export async function getStudyTime() {
  const { supabase } = await requireUser();
  const [rows, timer, subjects, topics, recent] = await Promise.all([
    allRows(supabase),
    findTimer(supabase),
    supabase.from("subjects").select("id, name").then(must<Pick<Subject, "id" | "name">[]>),
    supabase.from("topics").select("id, subject_id, title").order("position").then(must<Pick<Topic, "id" | "subject_id" | "title">[]>),
    supabase.from("study_sessions").select("*").not("ended_at", "is", null).order("started_at", { ascending: false }).limit(RECENT).then(must<StudySession[]>),
  ]);
  const summary = summarizeTime(rows, todayISO());
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const topicTitle = new Map(topics.map((t) => [t.id, t.title]));
  return {
    ...summary,
    timer,
    subjects: subjects
      .map((s) => ({
        ...s,
        seconds: summary.bySubject.get(s.id) ?? 0,
        topics: topics
          .filter((t) => t.subject_id === s.id)
          .map((t) => ({ ...t, seconds: summary.byTopic.get(t.id) ?? 0 }))
          .filter((t) => t.seconds > 0),
      }))
      .filter((s) => s.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds),
    recent: recent.map((r) => ({
      ...r,
      subjectName: subjectName.get(r.subject_id) ?? "",
      topicTitle: r.topic_id ? (topicTitle.get(r.topic_id) ?? null) : null,
    })),
  };
}
