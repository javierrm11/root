import "server-only";
import { must, type Db } from "@/lib/supabase/server";
import { topicFigures } from "./figures";
import { FILE_COLUMNS, type StudyFileMeta } from "./queries";

// Resumen del tema (spec 011): lo que lee Claude con ver_resumen_tema antes de escribirlo o cambiarlo.

export type TopicSummaryView = {
  topic: { id: string; title: string; subject_id: string; summary: string | null; summary_at: string | null };
  subjectName: string;
  figures: Array<{ id: string; description: string }>;
  files: StudyFileMeta[];
  contents: Array<{ title: string }>;
};

type TopicRow = TopicSummaryView["topic"] & { subjects: { name: string } | null };

/** El tema con su resumen, sus figuras, sus archivos (sin el texto) y su checklist. `null` si no existe o no es del usuario. */
export async function loadTopicSummary(supabase: Db, topicId: string): Promise<TopicSummaryView | null> {
  const [row, figures, files, contents] = await Promise.all([
    supabase
      .from("topics")
      .select("id, title, subject_id, summary, summary_at, subjects(name)")
      .eq("id", topicId)
      .maybeSingle()
      .then((res) => must(res) as unknown as TopicRow | null), // supabase-js tipa la relación como lista
    topicFigures(supabase, topicId),
    supabase.from("study_files").select(FILE_COLUMNS).eq("topic_id", topicId).order("created_at").then(must<StudyFileMeta[]>),
    supabase.from("topic_contents").select("title").eq("topic_id", topicId).order("position").order("created_at").then(must<Array<{ title: string }>>),
  ]);
  if (!row) return null;
  const { subjects, ...topic } = row;
  return { topic, subjectName: subjects?.name ?? "", figures, files, contents };
}
