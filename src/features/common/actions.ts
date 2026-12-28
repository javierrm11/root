"use server";

import { mutate } from "@/lib/actions";

/** Tablas cuyas filas se pueden borrar sin limpiar nada en Storage. */
const DELETABLE = [
  "topic_contents",
  "exams",
  "habits",
  "agenda_items",
  "inbox_items",
  "clients",
  "project_features",
  "time_entries",
  "ideas",
  "invoices",
  "expenses",
  "content_ideas",
  "publish_windows",
  "routines",
  "routine_exercises",
  "workouts",
  "workout_sets",
  "body_metrics",
  "goals",
  "practice_sets",
  "study_tasks",
  "study_sessions",
  "claude_requests",
  "notifications",
  "resume_advice",
  "topic_formulas",
  "contacts",
] as const;
export type DeletableTable = (typeof DELETABLE)[number];

/** Borrado genérico. RLS garantiza que solo se borran filas propias. */
export async function deleteRow(table: DeletableTable, id: string) {
  if (!DELETABLE.includes(table)) return { error: "Tabla no permitida" };
  return mutate(({ supabase }) => supabase.from(table).delete().eq("id", id));
}

/** Tablas con columna `done` que se pueden marcar desde el navegador. */
const FLAGGABLE = ["topic_contents", "agenda_items"] as const;

/** Alterna una columna booleana de una fila. */
export async function setFlag(table: (typeof FLAGGABLE)[number], id: string, done: boolean) {
  // Es una Server Action: el navegador puede mandar cualquier tabla.
  if (!FLAGGABLE.includes(table)) return { error: "Tabla no permitida" };
  return mutate(({ supabase }) => supabase.from(table).update({ done }).eq("id", id));
}
