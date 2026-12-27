import "server-only";
import { must, type Db } from "@/lib/supabase/server";
import { groupBy } from "@/lib/collections";
import type { ExerciseStatus, FileStatus, PracticeMode } from "@/lib/constants";
import type { Topic } from "@/lib/types";
import { computeMastery, effectiveMastery, examRatio, type MasteryBreakdown } from "./logic";

/** Dominio de un tema: el efectivo, si está en automático, el calculado y su desglose. */
export type TopicMastery = { value: number; auto: boolean; computed: number; breakdown: MasteryBreakdown };

type TypeRow = { id: string; topic_id: string; status: ExerciseStatus };
type SetRow = {
  exercise_type_id: string;
  mode: PracticeMode;
  correct: number | null;
  total: number | null;
  score: number | null;
  finished_at: string;
};
type ContentRow = { topic_id: string; done: boolean };
type FileRow = { topic_id: string; status: FileStatus | null };

/**
 * Dominio de cada tema (spec 010): lee las señales (tipos con su estado, la última tanda terminada
 * de cada tipo, contenidos y boletines) en cuatro consultas en paralelo y aplica `computeMastery`.
 * Es el único sitio que decide el dominio efectivo: nadie debe leer `topics.mastery` a pelo.
 */
export async function loadMasteries(
  supabase: Db,
  topics: Array<Pick<Topic, "id" | "mastery" | "mastery_manual">>,
): Promise<Map<string, TopicMastery>> {
  const result = new Map<string, TopicMastery>();
  if (!topics.length) return result;
  const ids = topics.map((t) => t.id);

  const [types, sets, contents, files] = await Promise.all([
    supabase.from("exercise_types").select("id, topic_id, status").in("topic_id", ids).then(must<TypeRow[]>),
    supabase
      .from("practice_sets")
      .select("exercise_type_id, mode, correct, total, score, finished_at, exercise_types!inner(topic_id)")
      .in("exercise_types.topic_id", ids)
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .then(must<SetRow[]>),
    supabase.from("topic_contents").select("topic_id, done").in("topic_id", ids).then(must<ContentRow[]>),
    supabase.from("study_files").select("topic_id, status").eq("kind", "boletin").in("topic_id", ids).then(must<FileRow[]>),
  ]);

  // Vienen de la más reciente a la más antigua: la primera de cada tipo es su última tanda terminada.
  // Un examen corregido aporta su nota entre 10; uno sin corregir no cuenta (spec 019, DP-3).
  const lastSet = new Map<string, { correct: number; total: number }>();
  for (const s of sets) {
    if (lastSet.has(s.exercise_type_id)) continue;
    if (s.mode === "examen") {
      const ratio = examRatio(s.score === null ? null : Number(s.score));
      if (ratio !== null) lastSet.set(s.exercise_type_id, { correct: ratio, total: 1 });
      continue;
    }
    lastSet.set(s.exercise_type_id, { correct: s.correct ?? 0, total: s.total ?? 0 });
  }
  const typesByTopic = groupBy(types, (t) => t.topic_id);
  const contentsByTopic = groupBy(contents, (c) => c.topic_id);
  const filesByTopic = groupBy(files, (f) => f.topic_id);

  for (const topic of topics) {
    const topicContents = contentsByTopic.get(topic.id) ?? [];
    const { value: computed, breakdown } = computeMastery({
      types: (typesByTopic.get(topic.id) ?? []).map((t) => ({ status: t.status, lastSet: lastSet.get(t.id) ?? null })),
      contents: { done: topicContents.filter((c) => c.done).length, total: topicContents.length },
      files: (filesByTopic.get(topic.id) ?? []).map((f) => f.status ?? "pendiente"),
    });
    result.set(topic.id, { value: effectiveMastery(topic, computed), auto: !topic.mastery_manual, computed, breakdown });
  }
  return result;
}

/** Sustituye `mastery` por el efectivo y añade si es automático, el calculado y el desglose. */
export function withMastery<T extends Pick<Topic, "id" | "mastery" | "mastery_manual">>(topic: T, masteries: Map<string, TopicMastery>) {
  // Un tema que no se pasó a loadMasteries cuenta como sin señales (calculado 0).
  const m = masteries.get(topic.id) ?? { value: effectiveMastery(topic, 0), auto: !topic.mastery_manual, computed: 0, breakdown: {} };
  return { ...topic, mastery: m.value, masteryAuto: m.auto, masteryComputed: m.computed, masteryBreakdown: m.breakdown };
}
