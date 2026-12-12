import "server-only";
import { must, type Db } from "@/lib/supabase/server";
import type { TopicFormula } from "@/lib/types";
import { FILE_COLUMNS, type StudyFileMeta } from "./queries";

// Fórmulas del tema (spec 014): lo que lee Claude con ver_formulas_tema antes de añadir o corregir.

export type TopicFormulasView = {
  topic: { id: string; title: string; subject_id: string };
  subjectName: string;
  formulas: TopicFormula[];
  files: StudyFileMeta[];
};

type TopicRow = TopicFormulasView["topic"] & { subjects: { name: string } | null };

/** El tema con sus fórmulas (por posición) y sus archivos (sin el texto). `null` si no existe o no es del usuario. */
export async function loadTopicFormulas(supabase: Db, topicId: string): Promise<TopicFormulasView | null> {
  const [row, formulas, files] = await Promise.all([
    supabase
      .from("topics")
      .select("id, title, subject_id, subjects(name)")
      .eq("id", topicId)
      .maybeSingle()
      .then((res) => must(res) as unknown as TopicRow | null), // supabase-js tipa la relación como lista
    supabase.from("topic_formulas").select("*").eq("topic_id", topicId).order("position").order("created_at").then(must<TopicFormula[]>),
    supabase.from("study_files").select(FILE_COLUMNS).eq("topic_id", topicId).order("created_at").then(must<StudyFileMeta[]>),
  ]);
  if (!row) return null;
  const { subjects, ...topic } = row;
  return { topic, subjectName: subjects?.name ?? "", formulas, files };
}
