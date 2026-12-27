"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { invalid, mutate, upsert, type ActionResult } from "@/lib/actions";
import {
  EDUCATION_KINDS,
  EDUCATION_LEVELS,
  EXAM_KINDS,
  EXERCISE_STATUS,
  FILE_KINDS,
  GUIDE_METHODS,
  PRACTICE_MODES,
  STUDY_TASK_KINDS,
  keysOf,
  type ExerciseStatus,
  type FileStatus,
  type GuideMethod,
  type PracticeMode,
} from "@/lib/constants";
import { coverFields, list, oneOf, optInt, optNumber, optText, text, uploadedFile } from "@/lib/form";
import { removePaths, removeRowFile } from "@/lib/storage";
import { figurePaths } from "./figures";
import type { Db } from "@/lib/supabase/server";
import { readFileText } from "./file-text";
import { NEXT_FILE_STATUS, isReadable, passed } from "./logic";
import { insertStudyTasks, rescheduleOverdueTasks, type StudyTaskInput } from "./plan";
import {
  duplicatePractice,
  editPractice,
  gradeExam,
  insertPractice,
  upsertExerciseTypes,
  type EditedPractice,
  type ExerciseTypeInput,
  type GradedExam,
  type PracticeItemInput,
} from "./practice";
import { GUIDE_SOURCE_REQUIRED, GuideSourceInput, PracticeCorrectionInput, PracticeTitleInput } from "./practice-input";
import { PracticeEditInput } from "./practice-edit";
import { SummaryInput } from "./summary-input";
import { FormulaInput, cleanFormula, formulaKey, type FormulaItemValue } from "./formula-input";

/** Siguiente posición al final de una lista ordenada. */
async function nextPosition(table: string, column: string, value: string, supabase: Db) {
  const { count } = await supabase.from(table).select("id", { count: "exact", head: true }).eq(column, value);
  return count ?? 0;
}

// ─── Asignaturas ────────────────────────────────────────────────────
function subjectFields(fd: FormData) {
  return {
    name: text(fd, "name"),
    code: optText(fd, "code"),
    description: optText(fd, "description"),
    course_year: optInt(fd, "course_year") ?? 1,
    semester: oneOf(fd, "semester", ["1", "2"], "1") === "2" ? 2 : 1,
    ...coverFields(fd),
  };
}

/** Crea (id = null) o edita una asignatura. La portada es opcional. */
export async function saveSubject(id: string | null, fd: FormData) {
  return mutate(async ({ supabase, userId }) => {
    const fields = subjectFields(fd);
    if (!fields.name) return invalid("Ponle un nombre a la asignatura");
    const cover = uploadedFile(fd, userId);
    if (id && cover) await removeRowFile(supabase, "subjects", id, "cover_path");
    return upsert(supabase, "subjects", id, { ...fields, ...(cover && { cover_path: cover.path }) });
  });
}

export async function deleteSubject(id: string) {
  const result = await mutate(async ({ supabase }) => {
    const [{ data: subject }, { data: files }] = await Promise.all([
      supabase.from("subjects").select("cover_path").eq("id", id).single(),
      supabase.from("study_files").select("storage_path").eq("subject_id", id),
    ]);
    const figures = await figurePaths(supabase, "subject", id);
    await removePaths(supabase, [subject?.cover_path, ...(files ?? []).map((f) => f.storage_path), ...figures]);
    return supabase.from("subjects").delete().eq("id", id);
  });
  if (result?.error) return result;
  redirect("/estudios");
}

// ─── Temas y contenidos ─────────────────────────────────────────────
export async function addTopic(subjectId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe el nombre del tema");
    const position = await nextPosition("topics", "subject_id", subjectId, supabase);
    return supabase.from("topics").insert({ subject_id: subjectId, title, position });
  });
}

/** Borra el tema y también sus archivos de Storage (las filas caen en cascada). */
export async function deleteTopic(id: string) {
  return mutate(async ({ supabase }) => {
    const { data: files } = await supabase.from("study_files").select("storage_path").eq("topic_id", id);
    await removePaths(supabase, [...(files ?? []).map((f) => f.storage_path), ...(await figurePaths(supabase, "topic", id))]);
    return supabase.from("topics").delete().eq("id", id);
  });
}

/** Fija el dominio a mano: deja de calcularse solo hasta `resetMastery` (D-029). */
export async function setMastery(topicId: string, mastery: number) {
  return mutate(({ supabase }) =>
    supabase
      .from("topics")
      .update({ mastery: Math.max(0, Math.min(5, mastery)), mastery_manual: true })
      .eq("id", topicId),
  );
}

/** Vuelve el tema a dominio automático. No toca `mastery`: deja de contar mientras sea automático. */
export async function resetMastery(topicId: string): Promise<ActionResult> {
  return mutate(({ supabase }) => supabase.from("topics").update({ mastery_manual: false }).eq("id", topicId));
}

export async function addContent(topicId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe el contenido");
    const position = await nextPosition("topic_contents", "topic_id", topicId, supabase);
    return supabase.from("topic_contents").insert({ topic_id: topicId, title, position });
  });
}

// ─── Archivos (PDF de teoría, boletines, generales) ─────────────────
export async function addStudyFile(subjectId: string, topicId: string | null, fd: FormData) {
  return mutate(async ({ supabase, userId }) => {
    const file = uploadedFile(fd, userId);
    if (!file) return invalid("Elige un archivo");
    const kind = topicId ? oneOf(fd, "kind", keysOf(FILE_KINDS), "teoria") : "general";
    const { data: row, error } = await supabase
      .from("study_files")
      .insert({
        subject_id: subjectId,
        topic_id: topicId,
        kind,
        name: text(fd, "name") || file.name,
        storage_path: file.path,
        size_bytes: file.size,
        mime_type: file.mime,
        status: kind === "boletin" ? "pendiente" : null,
      })
      .select("id, storage_path, mime_type")
      .single();
    if (error) return { error };
    // El texto para Claude se saca después de responder, para no hacer esperar a la subida.
    if (isReadable(row.mime_type)) after(() => readFileText(supabase, row).then(() => undefined, console.error));
  });
}

/** Vuelve a sacar el texto de un archivo (si la lectura salió mal o el archivo es de antes). */
export async function rereadStudyFile(id: string) {
  return mutate(async ({ supabase }) => {
    const { data: file } = await supabase.from("study_files").select("id, storage_path, mime_type").eq("id", id).single();
    if (!file || !(await readFileText(supabase, file))) return invalid("No se ha podido leer el archivo");
  });
}

export async function cycleFileStatus(id: string, current: FileStatus) {
  return mutate(({ supabase }) => supabase.from("study_files").update({ status: NEXT_FILE_STATUS[current] }).eq("id", id));
}

export async function deleteStudyFile(id: string) {
  return mutate(async ({ supabase }) => {
    await removeRowFile(supabase, "study_files", id, "storage_path");
    return supabase.from("study_files").delete().eq("id", id);
  });
}

// ─── Práctica por tipos de ejercicio ────────────────────────────────
/** Guarda los tipos de ejercicio de un tema (los que detecta Claude). Devuelve sus ids. */
export async function saveExerciseTypes(topicId: string, tipos: ExerciseTypeInput[]) {
  let saved: Awaited<ReturnType<typeof upsertExerciseTypes>> = [];
  const result = await mutate(async ({ supabase }) => {
    saved = await upsertExerciseTypes(supabase, topicId, tipos);
  });
  return result ?? { tipos: saved };
}

/** Añadir un tipo a mano, desde el tema. */
export async function addExerciseType(topicId: string, fd: FormData) {
  const nombre = text(fd, "name");
  if (!nombre) return { error: "Escribe el tipo de ejercicio" };
  const result = await saveExerciseTypes(topicId, [{ nombre }]);
  return "error" in result ? result : undefined;
}

/**
 * Guarda la guía de un tipo con su método (spec 012). Con `profesora` la fuente es obligatoria;
 * con `claude` es opcional y sirve de motivo. Siempre escribe método y fuente: al sustituir la guía se sustituyen los dos.
 */
export async function saveGuide(typeId: string, guide: string, method: string, source?: string | null) {
  return mutate(({ supabase }) => {
    if (!guide.trim()) return invalid("La guía está vacía");
    if (!keysOf(GUIDE_METHODS).includes(method as GuideMethod)) return invalid("Método no válido");
    const trimmed = source?.trim() || null;
    if (trimmed) {
      const parsed = GuideSourceInput.safeParse(trimmed);
      if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? "Fuente no válida");
    }
    if (method === "profesora" && !trimmed) return invalid(GUIDE_SOURCE_REQUIRED);
    return supabase
      .from("exercise_types")
      .update({ guide, guide_at: new Date().toISOString(), guide_method: method, guide_source: trimmed })
      .eq("id", typeId);
  });
}

/**
 * Sustituye el resumen del tema (lo escribe Claude por MCP, spec 011) y devuelve lo que necesita el aviso:
 * su título, su asignatura y si ya tenía resumen. Valida también aquí, no solo en el esquema de la herramienta.
 */
export async function saveTopicSummary(
  topicId: string,
  summary: string,
): Promise<{ error?: string } | { topic: { title: string; subject_id: string; hadSummary: boolean } }> {
  let topic = null as { title: string; subject_id: string; hadSummary: boolean } | null;
  const result = await mutate(async ({ supabase }) => {
    const input = SummaryInput.safeParse(summary);
    if (!input.success) return invalid(input.error.issues[0]?.message ?? "Resumen no válido");
    const { data: before } = await supabase.from("topics").select("title, subject_id, summary").eq("id", topicId).maybeSingle();
    if (!before) return invalid("Tema no encontrado");
    topic = { title: before.title, subject_id: before.subject_id, hadSummary: Boolean(before.summary?.trim()) };
    return supabase.from("topics").update({ summary: input.data, summary_at: new Date().toISOString() }).eq("id", topicId);
  });
  return result ?? { topic: topic! };
}

// ─── Fórmulas del tema (spec 014) ───────────────────────────────────
/** Posición al final de las fórmulas del tema (la mayor + 1: borrar una no deja huecos que se pisen). */
async function nextFormulaPosition(supabase: Db, topicId: string) {
  const { data } = await supabase.from("topic_formulas").select("position").eq("topic_id", topicId).order("position", { ascending: false }).limit(1);
  return data?.length ? data[0].position + 1 : 0;
}

/** Los campos de la hoja (título, fórmula y explicación) validados, con la fórmula sin los $ de los extremos. */
function formulaFields(fd: FormData): { error: string } | { error?: undefined; fields: { title: string; formula: string; explanation: string | null } } {
  const parsed = FormulaInput.safeParse({
    titulo: text(fd, "title"),
    formula: cleanFormula(text(fd, "formula")),
    explicacion: text(fd, "explanation"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Fórmula no válida" };
  const { titulo, formula, explicacion } = parsed.data;
  return { fields: { title: titulo, formula, explanation: explicacion || null } };
}

/** Añade una fórmula a mano al final de la lista del tema. */
export async function addFormula(topicId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const parsed = formulaFields(fd);
    if (parsed.error !== undefined) return invalid(parsed.error);
    // La FK de `topic_id` no pasa por RLS (backlog #4): se comprueba que el tema es del usuario.
    const { data: topic } = await supabase.from("topics").select("id").eq("id", topicId).maybeSingle();
    if (!topic) return invalid("Tema no encontrado");
    const position = await nextFormulaPosition(supabase, topicId);
    return supabase.from("topic_formulas").insert({ topic_id: topicId, ...parsed.fields, position });
  });
}

/** Edita título, fórmula y explicación de una fórmula (la posición no cambia). */
export async function updateFormula(id: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const parsed = formulaFields(fd);
    if (parsed.error !== undefined) return invalid(parsed.error);
    const { data, error } = await supabase.from("topic_formulas").update(parsed.fields).eq("id", id).select("id");
    if (error) return { error };
    if (!data?.length) return invalid(`Fórmula no encontrada: ${id}`);
  });
}

/**
 * Guarda las fórmulas que manda Claude por MCP (spec 014): las que llevan `id` se editan y las demás se añaden al final.
 * Nunca borra. Las repetidas (por `formulaKey`) se omiten y se devuelven con su título. Si alguna `id` no es de este tema,
 * no se guarda nada. Devuelve lo que necesita el aviso con variables de fuera, como `saveTopicSummary`.
 */
export async function saveFormulas(
  topicId: string,
  formulas: FormulaItemValue[],
): Promise<{ error: string } | { topic: { title: string; subject_id: string }; creadas: number; editadas: number; omitidas: string[] }> {
  let done = null as { topic: { title: string; subject_id: string }; creadas: number; editadas: number; omitidas: string[] } | null;
  const result = await mutate(async ({ supabase }) => {
    // `explanation` undefined = Claude no la mandó: al editar se conserva la que hay (puede ser del usuario).
    const items: Array<{ id?: string; title: string; formula: string; explanation: string | null | undefined }> = [];
    for (const item of formulas) {
      const parsed = FormulaInput.safeParse({ ...item, formula: cleanFormula(item.formula) });
      if (!parsed.success) return invalid(parsed.error.issues[0]?.message ?? "Fórmula no válida");
      items.push({ id: item.id, title: parsed.data.titulo, formula: parsed.data.formula, explanation: item.explicacion === undefined ? undefined : parsed.data.explicacion || null });
    }

    const { data: topic } = await supabase.from("topics").select("title, subject_id").eq("id", topicId).maybeSingle();
    if (!topic) return invalid("Tema no encontrado");
    const { data: existing, error } = await supabase.from("topic_formulas").select("id, formula, position").eq("topic_id", topicId);
    if (error) return { error };
    const current = existing ?? [];

    // Todas las `id` tienen que ser de este tema: si no, no se guarda nada.
    const known = new Set(current.map((f) => f.id));
    const unknown = items.find((f) => f.id && !known.has(f.id));
    if (unknown) return invalid(`Fórmula no encontrada: ${unknown.id}`);

    const edits = items.filter((f) => f.id);
    const editedIds = new Set(edits.map((f) => f.id));
    const seen = new Set([...current.filter((f) => !editedIds.has(f.id)).map((f) => formulaKey(f.formula)), ...edits.map((f) => formulaKey(f.formula))]);
    const omitidas: string[] = [];
    const created: typeof items = [];
    for (const item of items.filter((f) => !f.id)) {
      const key = formulaKey(item.formula);
      if (seen.has(key)) omitidas.push(item.title);
      else {
        seen.add(key);
        created.push(item);
      }
    }

    for (const { id, title, formula, explanation } of edits) {
      const changes = explanation === undefined ? { title, formula } : { title, formula, explanation };
      const { error: updateError } = await supabase.from("topic_formulas").update(changes).eq("id", id!);
      if (updateError) return { error: updateError };
    }
    if (created.length) {
      const first = current.length ? Math.max(...current.map((f) => f.position)) + 1 : 0;
      const { error: insertError } = await supabase
        .from("topic_formulas")
        .insert(created.map((f, i) => ({ topic_id: topicId, title: f.title, formula: f.formula, explanation: f.explanation ?? null, position: first + i })));
      if (insertError) return { error: insertError };
    }
    done = { topic: { title: topic.title, subject_id: topic.subject_id }, creadas: created.length, editadas: edits.length, omitidas };
  });
  return result?.error ? { error: result.error } : { ...done! };
}

export async function setExerciseStatus(typeId: string, status: ExerciseStatus) {
  if (!keysOf(EXERCISE_STATUS).includes(status)) return { error: "Estado no válido" };
  return mutate(({ supabase }) => supabase.from("exercise_types").update({ status }).eq("id", typeId));
}

/** Borra el tipo (con sus tandas) y vuelve a la asignatura. */
export async function deleteExerciseType(typeId: string) {
  let subjectId = "";
  const result = await mutate(async ({ supabase }) => {
    const { data } = await supabase.from("exercise_types").select("topics(subject_id)").eq("id", typeId).single();
    subjectId = (data?.topics as unknown as { subject_id: string } | null)?.subject_id ?? "";
    await removePaths(supabase, await figurePaths(supabase, "type", typeId));
    return supabase.from("exercise_types").delete().eq("id", typeId);
  });
  if (result?.error) return result;
  redirect(subjectId ? `/estudios/asignatura/${subjectId}` : "/estudios");
}

/** Crea una tanda de práctica (la usa Claude por MCP). Devuelve su id. */
export async function createPractice(typeId: string, mode: PracticeMode, items: PracticeItemInput[], title: string) {
  if (!keysOf(PRACTICE_MODES).includes(mode)) return { error: "Modalidad no válida" };
  const parsed = PracticeTitleInput.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let id = "";
  const result = await mutate(async ({ supabase }) => {
    id = await insertPractice(supabase, typeId, mode, items, parsed.data);
  });
  return result ?? { id };
}

/**
 * Cambia el título y/o los ejercicios de una tanda conservando las respuestas de lo que no cambia (la usa Claude por MCP).
 * Devuelve lo que necesita el aviso.
 */
export async function updatePractice(setId: string, input: PracticeEditInput): Promise<{ error?: string } | { set: EditedPractice }> {
  const parsed = PracticeEditInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Tanda no válida" };
  let set = null as EditedPractice | null;
  const result = await mutate(async ({ supabase }) => {
    if (parsed.data.titulo === undefined && parsed.data.ejercicios === undefined)
      return invalid("No hay nada que cambiar: manda titulo o ejercicios");
    set = await editPractice(supabase, setId, parsed.data);
  });
  return result ?? { set: set! };
}

/**
 * Guarda la corrección de un examen: nota sobre 10 y comentarios (la usa Claude por MCP, spec 019).
 * Devuelve lo que necesita el aviso, o `{ error }` sin haber guardado nada.
 */
export async function savePracticeCorrection(input: PracticeCorrectionInput): Promise<{ error?: string } | { graded: GradedExam }> {
  const parsed = PracticeCorrectionInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Corrección no válida" };
  let graded = null as GradedExam | null;
  const result = await mutate(async ({ supabase }) => {
    graded = await gradeExam(supabase, parsed.data);
  });
  return result ?? { graded: graded! };
}

/** Guarda la respuesta de un ejercicio. No refresca para no cortar la tanda. Un examen no se responde en la app. */
export async function answerPracticeItem(itemId: string, chosenOption: number | null, correct: boolean) {
  return mutate(
    async ({ supabase }) => {
      const { data: item, error } = await supabase.from("practice_items").select("practice_sets(mode)").eq("id", itemId).maybeSingle();
      if (error) return { error };
      if (!item) return invalid("Ejercicio no encontrado");
      if ((item.practice_sets as unknown as { mode: PracticeMode } | null)?.mode === "examen")
        return invalid("Un examen no se responde en la app: se hace en papel y lo corrige Claude");
      return supabase
        .from("practice_items")
        .update({ chosen_option: chosenOption, correct, answered_at: new Date().toISOString() })
        .eq("id", itemId);
    },
    { refreshRoute: false },
  );
}

/** Repite una tanda: crea una copia sin respuestas y abre la copia. Si falla, devuelve `{ error }`. */
export async function repeatPractice(setId: string) {
  let id = "";
  const result = await mutate(async ({ supabase }) => {
    id = await duplicatePractice(supabase, setId);
  });
  if (result?.error) return result;
  redirect(`/estudios/practica/${id}`);
}

/**
 * Cierra la tanda: cuenta aciertos y, si llega al mínimo, da el tipo por dominado.
 * Un examen solo se termina (`total` = ejercicios, `correct` vacío): ni aciertos ni estado del tipo hasta que Claude lo corrija.
 */
export async function finishPractice(setId: string) {
  return mutate(
    async ({ supabase }) => {
      const [{ data: set }, { data: items }] = await Promise.all([
        supabase.from("practice_sets").select("exercise_type_id, mode, corrected_at, finished_at").eq("id", setId).single(),
        supabase.from("practice_items").select("correct").eq("set_id", setId),
      ]);
      if (!set) return invalid("Tanda no encontrada");
      const total = items?.length ?? 0;
      if (set.mode === "examen" && set.corrected_at) return invalid("Este examen ya está corregido");
      if (set.mode === "examen" && set.finished_at) return invalid("Este examen ya está terminado");
      if (set.mode === "examen")
        return supabase.from("practice_sets").update({ correct: null, total, finished_at: new Date().toISOString() }).eq("id", setId);
      const correct = (items ?? []).filter((i) => i.correct).length;
      const { error } = await supabase
        .from("practice_sets")
        .update({ correct, total, finished_at: new Date().toISOString() })
        .eq("id", setId);
      if (error) return { error };
      return supabase
        .from("exercise_types")
        .update({ status: passed(correct, total) ? "dominado" : "practicando" })
        .eq("id", set.exercise_type_id);
    },
    { refreshRoute: false },
  );
}

// ─── Plan de exámenes ───────────────────────────────────────────────
export async function toggleStudyTask(id: string, done: boolean) {
  return mutate(({ supabase }) =>
    supabase.from("study_tasks").update({ done, done_at: done ? new Date().toISOString() : null }).eq("id", id),
  );
}

/** Añadir una tarea al plan a mano. */
export async function addStudyTask(fd: FormData) {
  return mutate(async ({ supabase }) => {
    const title = text(fd, "title");
    const day = text(fd, "day");
    if (!title || !day) return invalid("Pon el día y qué hay que hacer");
    await insertStudyTasks(supabase, [
      {
        dia: day,
        titulo: title,
        tipo: oneOf(fd, "kind", keysOf(STUDY_TASK_KINDS), "estudiar"),
        asignatura_id: optText(fd, "subject_id") ?? undefined,
        notas: optText(fd, "notes") ?? undefined,
      },
    ]);
  });
}

/** Crea varias tareas de golpe (Claude por MCP). Con `replaceFrom` rehace el plan desde ese día. */
export async function createStudyTasks(tasks: StudyTaskInput[], replaceFrom?: string) {
  let created = 0;
  const result = await mutate(async ({ supabase }) => {
    created = await insertStudyTasks(supabase, tasks, replaceFrom);
  });
  return result ?? { creadas: created };
}

export async function moveStudyTask(id: string, day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Fecha no válida" };
  return mutate(({ supabase }) => supabase.from("study_tasks").update({ day }).eq("id", id));
}

/** Reparte las tareas atrasadas entre los próximos días (antes de cada examen). */
export async function rescheduleStudyPlan() {
  let moved = 0;
  const result = await mutate(async ({ supabase }) => {
    moved = await rescheduleOverdueTasks(supabase);
  });
  return result ?? { movidas: moved };
}

/** Botón "Reorganizar lo atrasado" de la pestaña Plan. */
export async function reorganizeOverdue() {
  const result = await rescheduleStudyPlan();
  return "error" in result ? { error: result.error } : undefined;
}

/** Borra las tareas pendientes de un rango (opcionalmente de una asignatura). */
export async function deleteStudyTasks(from: string, to?: string, subjectId?: string) {
  return mutate(({ supabase }) => {
    let q = supabase.from("study_tasks").delete().eq("done", false).gte("day", from);
    if (to) q = q.lte("day", to);
    if (subjectId) q = q.eq("subject_id", subjectId);
    return q;
  });
}

// ─── Exámenes ───────────────────────────────────────────────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Temas del examen (`topic_ids`, de las casillas o separados por comas). Sin ninguno, entran todos.
 * Comprueba que todos son de la asignatura del examen (D-028).
 */
async function examTopicIds(supabase: Db, subjectId: string, fd: FormData) {
  const ids = [...new Set(list(fd, "topic_ids"))];
  const valid = ids.filter((topicId) => UUID.test(topicId));
  const { data, error } = valid.length
    ? await supabase.from("topics").select("id").eq("subject_id", subjectId).in("id", valid)
    : { data: [], error: null };
  if (error) return { error };
  const own = new Set((data ?? []).map((t) => t.id as string));
  const foreign = ids.find((topicId) => !own.has(topicId));
  if (foreign) return invalid(`El tema ${foreign} no es de esta asignatura`);
  return { ids };
}

export async function saveExam(id: string | null, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const subjectId = text(fd, "subject_id");
    const examDate = text(fd, "exam_date");
    if (!subjectId || !examDate) return invalid("Elige asignatura y fecha");
    const topics = await examTopicIds(supabase, subjectId, fd);
    if ("error" in topics) return topics;
    const fields = {
      topic_ids: topics.ids,
      subject_id: subjectId,
      exam_date: examDate,
      kind: oneOf(fd, "kind", keysOf(EXAM_KINDS), "final"),
      title: optText(fd, "title"),
      start_time: optText(fd, "start_time"),
      grade: optNumber(fd, "grade"),
      notes: optText(fd, "notes"),
    };
    return upsert(supabase, "exams", id, fields);
  });
}

// ─── Historial académico ────────────────────────────────────────────
export async function saveEducation(id: string | null, fd: FormData) {
  return mutate(async ({ supabase, userId }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe el nombre del título o curso");
    const certificate = uploadedFile(fd, userId);
    const fields = {
      title,
      kind: oneOf(fd, "kind", keysOf(EDUCATION_KINDS), "titulacion"),
      level: oneOf(fd, "level", keysOf(EDUCATION_LEVELS), "otro"),
      center: optText(fd, "center"),
      start_year: optInt(fd, "start_year"),
      end_year: optInt(fd, "end_year"),
      hours: optInt(fd, "hours"),
      grade: optText(fd, "grade"),
      notes: optText(fd, "notes"),
      ...(certificate && { certificate_path: certificate.path }),
    };
    if (id && certificate) await removeRowFile(supabase, "education", id, "certificate_path");
    return upsert(supabase, "education", id, fields);
  });
}

export async function deleteEducation(id: string) {
  return mutate(async ({ supabase }) => {
    await removeRowFile(supabase, "education", id, "certificate_path");
    return supabase.from("education").delete().eq("id", id);
  });
}
