import "server-only";
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";
import type { Db } from "@/lib/supabase/server";
import type { ExerciseType, PracticeItem, PracticeSet } from "@/lib/types";
import { examPassed, passed, practiceSetTitle, repeatedTitle } from "./logic";
import { PracticeCorrectionInput, checkItems, itemFields, type PracticeItemInput } from "./practice-input";
import { EXAM_CORRECTED_ERROR, editOutcome, planPracticeEdit, type EditOutcome, type ExistingItem, type PracticeEditInput } from "./practice-edit";

// Lo que usa Claude (MCP) en el método de estudio por tipos de ejercicio.
// Los esquemas usan nombres en español porque son los que ve Claude.

export const ExerciseTypeInput = z.object({
  nombre: z.string().min(1).max(160).describe("Nombre corto del tipo, p. ej. «Árbol de recubrimiento mínimo con Kruskal»"),
  descripcion: z.string().optional().describe("Qué piden estos ejercicios y cómo reconocerlos"),
  cantidad: z.number().int().min(0).optional().describe("Cuántos ejercicios del boletín son de este tipo"),
  ejercicios: z.string().optional().describe("Cuáles son, p. ej. «1, 4 y 7»"),
});

// El esquema de los ejercicios vive en `practice-input.ts` (puro); se reexporta para no cambiar los imports.
export { PracticeItemInput } from "./practice-input";

export type ExerciseTypeInput = z.infer<typeof ExerciseTypeInput>;

const fail = (message: string): never => {
  throw new Error(message);
};

/** Añade los tipos de un tema; si ya hay uno con el mismo nombre, lo actualiza. */
export async function upsertExerciseTypes(supabase: Db, topicId: string, tipos: ExerciseTypeInput[]) {
  const { data: existing } = await supabase.from("exercise_types").select("id, name").eq("topic_id", topicId);
  const byName = new Map((existing ?? []).map((t) => [t.name.trim().toLowerCase(), t.id as string]));
  let position = existing?.length ?? 0;
  const saved: Array<{ id: string; nombre: string }> = [];
  for (const t of tipos) {
    const fields = {
      name: t.nombre.trim(),
      description: t.descripcion ?? null,
      count: t.cantidad ?? null,
      examples: t.ejercicios ?? null,
    };
    const id = byName.get(fields.name.toLowerCase());
    const { data, error } = id
      ? await supabase.from("exercise_types").update(fields).eq("id", id).select("id").single()
      : await supabase.from("exercise_types").insert({ ...fields, topic_id: topicId, position: position++ }).select("id").single();
    if (error) fail(error.message);
    saved.push({ id: data!.id, nombre: fields.name });
  }
  return saved;
}

/** Crea una tanda con sus ejercicios y pone el tipo en "practicando" si estaba pendiente. Devuelve su id. */
export async function insertPractice(supabase: Db, typeId: string, mode: PracticeMode, items: PracticeItemInput[], title: string) {
  const problem = checkItems(mode, items);
  if (problem) fail(problem);
  const { data: set, error } = await supabase.from("practice_sets").insert({ exercise_type_id: typeId, mode, title }).select("id").single();
  if (error) fail(error.message);
  const { error: itemsError } = await supabase
    .from("practice_items")
    .insert(items.map((item, position) => ({ set_id: set!.id, ...itemFields(mode, item, position) })));
  if (itemsError) {
    await supabase.from("practice_sets").delete().eq("id", set!.id);
    fail(itemsError.message);
  }
  await supabase.from("exercise_types").update({ status: "practicando" }).eq("id", typeId).eq("status", "pendiente");
  return set!.id as string;
}

/**
 * Copia una tanda con sus ejercicios en el mismo orden y sin respuestas (fix repetir-tanda). Devuelve el id de la copia.
 * La original no se toca y el estado del tipo tampoco. Lanza «Tanda no encontrada» si no existe o no es tuya (RLS).
 */
export async function duplicatePractice(supabase: Db, setId: string): Promise<string> {
  const { data: set, error } = await supabase
    .from("practice_sets")
    .select("id, exercise_type_id, mode, title, created_at")
    .eq("id", setId)
    .maybeSingle();
  if (error) fail(error.message);
  if (!set) return fail("Tanda no encontrada");
  const [items, before] = await Promise.all([
    supabase
      .from("practice_items")
      .select("question, options, correct_option, answer, hint, solution, position")
      .eq("set_id", setId)
      .order("position"),
    supabase
      .from("practice_sets")
      .select("id", { count: "exact", head: true })
      .eq("exercise_type_id", set.exercise_type_id)
      .lte("created_at", set.created_at),
  ]);
  if (items.error) fail(items.error.message);
  if (before.error) fail(before.error.message);

  const title = repeatedTitle(set.title, Math.max(before.count ?? 1, 1));
  const { data: copy, error: copyError } = await supabase
    .from("practice_sets")
    .insert({ exercise_type_id: set.exercise_type_id, mode: set.mode, title })
    .select("id")
    .single();
  if (copyError) fail(copyError.message);
  const rows = items.data ?? [];
  if (rows.length) {
    const { error: itemsError } = await supabase.from("practice_items").insert(rows.map((row) => ({ ...row, set_id: copy!.id })));
    if (itemsError) {
      await supabase.from("practice_sets").delete().eq("id", copy!.id);
      fail(itemsError.message);
    }
  }
  return copy!.id as string;
}

/** Tipo de ejercicio con su tema y asignatura (para los prompts y las cabeceras). */
export async function loadExerciseType(supabase: Db, typeId: string) {
  const { data } = await supabase
    .from("exercise_types")
    .select("*, topics(id, title, subject_id, subjects(name))")
    .eq("id", typeId)
    .maybeSingle();
  if (!data) return null;
  const topic = data.topics as unknown as { id: string; title: string; subject_id: string; subjects: { name: string } | null };
  return { type: data as ExerciseType, topic: { id: topic.id, title: topic.title, subjectId: topic.subject_id, subjectName: topic.subjects?.name ?? "" } };
}

export type PracticeSetView = {
  set: PracticeSet;
  items: PracticeItem[];
  type: ExerciseType;
  topic: { id: string; title: string; subjectId: string; subjectName: string };
  /** Orden de creación dentro del tipo (la más antigua es la 1): el «N» de «Tanda N». */
  number: number;
};

/** Una tanda con sus ejercicios, su tipo y tema, y su número; `null` si no existe (o no es tuya, por RLS). */
export async function viewPractice(supabase: Db, setId: string): Promise<PracticeSetView | null> {
  const { data: set, error } = await supabase.from("practice_sets").select("*").eq("id", setId).maybeSingle();
  if (error) fail(error.message);
  if (!set) return null;
  const row = set as PracticeSet;
  const [items, loaded, before] = await Promise.all([
    supabase.from("practice_items").select("*").eq("set_id", setId).order("position"),
    loadExerciseType(supabase, row.exercise_type_id),
    supabase
      .from("practice_sets")
      .select("id", { count: "exact", head: true })
      .eq("exercise_type_id", row.exercise_type_id)
      .lte("created_at", row.created_at),
  ]);
  if (items.error) fail(items.error.message);
  if (before.error) fail(before.error.message);
  if (!loaded) return null;
  return { set: row, items: (items.data ?? []) as PracticeItem[], ...loaded, number: Math.max(before.count ?? 1, 1) };
}

export type EditedPractice = {
  id: string;
  /** Título tras editar: el nuevo, el que tenía o «Tanda N». */
  title: string;
  typeId: string;
  /** Ejercicios sin responder tras editar. */
  pending: number;
  outcome: EditOutcome["kind"];
  /** Spec 019: es un examen (no tiene respuestas, así que `pending` no cuenta). */
  exam: boolean;
};

/**
 * Edita una tanda conservando las respuestas de lo que no cambia (spec 012, §2.3).
 * Valida todo antes de escribir y escribe en este orden: ejercicios existentes, nuevos, borrados y, al final, la tanda.
 * Lanza un Error con el mensaje si algo falla.
 */
export async function editPractice(supabase: Db, setId: string, input: PracticeEditInput): Promise<EditedPractice> {
  if (input.titulo === undefined && input.ejercicios === undefined) fail("No hay nada que cambiar: manda titulo o ejercicios");

  const { data: set, error } = await supabase
    .from("practice_sets")
    .select("id, exercise_type_id, mode, title, finished_at, created_at, corrected_at")
    .eq("id", setId)
    .maybeSingle();
  if (error) fail(error.message);
  if (!set) return fail("Tanda no encontrada");
  // Un examen corregido no se edita (spec 019); uno sin corregir sí, y no se reabre: no tiene respuestas que perder.
  const isExam = set.mode === "examen";
  if (isExam && set.corrected_at) fail(EXAM_CORRECTED_ERROR);
  const { data: rows, error: itemsError } = await supabase
    .from("practice_items")
    .select("id, question, options, correct_option, chosen_option, correct")
    .eq("set_id", setId)
    .order("position");
  if (itemsError) fail(itemsError.message);
  const existing = (rows ?? []) as ExistingItem[];
  const wasFinished = Boolean(set.finished_at);

  // Sin ejercicios nuevos solo se cambia el título: no se toca nada más.
  let answers = existing.map((item) => item.correct);
  let outcome: EditOutcome = { kind: wasFinished ? "terminada" : "abierta" } as EditOutcome;
  const setFields: { title?: string; correct?: number | null; total?: number | null; finished_at?: null } = {};
  if (input.titulo !== undefined) setFields.title = input.titulo;

  if (input.ejercicios) {
    const plan = planPracticeEdit(set.mode as PracticeMode, existing, input.ejercicios);
    if ("error" in plan) fail(plan.error);
    else {
      for (const update of plan.updates) {
        const { error: updateError } = await supabase.from("practice_items").update(update.fields).eq("id", update.id);
        if (updateError) fail(updateError.message);
      }
      if (plan.inserts.length) {
        const { error: insertError } = await supabase.from("practice_items").insert(plan.inserts.map((fields) => ({ set_id: setId, ...fields })));
        if (insertError) fail(insertError.message);
      }
      if (plan.deletes.length) {
        const { error: deleteError } = await supabase.from("practice_items").delete().in("id", plan.deletes);
        if (deleteError) fail(deleteError.message);
      }
      answers = plan.answers;
      if (isExam) {
        // Sin respuestas: no se reabre y, si ya estaba terminado, `total` sigue siendo el número de ejercicios.
        if (wasFinished) setFields.total = plan.answers.length;
      } else {
        outcome = editOutcome(plan.answers, wasFinished);
        if (outcome.kind === "terminada") Object.assign(setFields, { correct: outcome.correct, total: outcome.total });
        if (outcome.kind === "reabierta") Object.assign(setFields, { finished_at: null, correct: null, total: null });
      }
    }
  }

  if (Object.keys(setFields).length) {
    const { error: setError } = await supabase.from("practice_sets").update(setFields).eq("id", setId);
    if (setError) fail(setError.message);
  }

  // El estado del tipo solo se recalcula si esta es la última tanda terminada del tipo (DP-P7);
  // si la tanda se reabre, el tipo no cambia.
  if (!isExam && outcome.kind === "terminada" && input.ejercicios) {
    const { count, error: laterError } = await supabase
      .from("practice_sets")
      .select("id", { count: "exact", head: true })
      .eq("exercise_type_id", set.exercise_type_id)
      .neq("id", setId)
      .gt("finished_at", set.finished_at);
    if (laterError) fail(laterError.message);
    if (!count) {
      const { error: typeError } = await supabase
        .from("exercise_types")
        .update({ status: passed(outcome.correct, outcome.total) ? "dominado" : "practicando" })
        .eq("id", set.exercise_type_id);
      if (typeError) fail(typeError.message);
    }
  }

  let title = input.titulo ?? set.title?.trim();
  if (!title) {
    const { count } = await supabase
      .from("practice_sets")
      .select("id", { count: "exact", head: true })
      .eq("exercise_type_id", set.exercise_type_id)
      .lte("created_at", set.created_at);
    title = practiceSetTitle({ title: null }, Math.max(count ?? 1, 1));
  }
  return {
    id: setId,
    title,
    typeId: set.exercise_type_id as string,
    pending: isExam ? 0 : answers.filter((answer) => answer === null).length,
    outcome: outcome.kind,
    exam: isExam,
  };
}

export type GradedExam = {
  id: string;
  /** Título de la tanda (el suyo o «Tanda N»). */
  title: string;
  typeId: string;
  /** Nota guardada, sobre 10 y a 1 decimal. */
  score: number;
  /** Estado en el que queda el tipo de ejercicio. */
  typeStatus: "dominado" | "practicando";
  /** Si el estado del tipo se ha recalculado (la tanda es la última terminada del tipo). */
  typeUpdated: boolean;
};

/**
 * Guarda la corrección de un examen que hace Claude (spec 019): nota sobre 10, comentario general y un comentario por ejercicio.
 * Valida todo antes de escribir (tanda propia, de examen y terminada; ejercicios de esa tanda). Una corrección nueva sustituye
 * a la anterior, también los comentarios por ejercicio. El estado del tipo se recalcula solo si es la última tanda terminada.
 * Lanza un Error con el mensaje si algo falla.
 */
export async function gradeExam(supabase: Db, rawInput: PracticeCorrectionInput): Promise<GradedExam> {
  const parsed = PracticeCorrectionInput.safeParse(rawInput);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Corrección no válida");
  const input = parsed.data;

  const { data: set, error } = await supabase
    .from("practice_sets")
    .select("id, exercise_type_id, mode, title, finished_at, created_at")
    .eq("id", input.practice_set_id)
    .maybeSingle();
  if (error) fail(error.message);
  if (!set) return fail("Tanda no encontrada");
  if (set.mode !== "examen") fail("Solo se corrigen las tandas de examen");
  if (!set.finished_at) fail("El examen aún no está terminado: se corrige cuando el usuario lo termina");

  const { data: rows, error: itemsError } = await supabase.from("practice_items").select("id").eq("set_id", set.id);
  if (itemsError) fail(itemsError.message);
  const own = new Set((rows ?? []).map((row) => row.id as string));
  const foreign = (input.ejercicios ?? []).findIndex((e) => !own.has(e.id));
  if (foreign >= 0) fail(`El ejercicio ${foreign + 1} de la corrección no es de esta tanda`);

  const { error: setError } = await supabase
    .from("practice_sets")
    .update({ score: input.nota, feedback: input.comentario, corrected_at: new Date().toISOString() })
    .eq("id", set.id);
  if (setError) fail(setError.message);
  // La corrección nueva sustituye a la anterior: se vacían todos los comentarios y se ponen los citados.
  const { error: clearError } = await supabase.from("practice_items").update({ feedback: null }).eq("set_id", set.id).not("feedback", "is", null);
  if (clearError) fail(clearError.message);
  for (const item of input.ejercicios ?? []) {
    const { error: itemError } = await supabase.from("practice_items").update({ feedback: item.comentario }).eq("id", item.id).eq("set_id", set.id);
    if (itemError) fail(itemError.message);
  }

  // El estado del tipo solo cambia si esta es la última tanda terminada del tipo (igual que al editar una tanda).
  const status = examPassed(input.nota) ? "dominado" : "practicando";
  const { count: later, error: laterError } = await supabase
    .from("practice_sets")
    .select("id", { count: "exact", head: true })
    .eq("exercise_type_id", set.exercise_type_id)
    .neq("id", set.id)
    .gt("finished_at", set.finished_at);
  if (laterError) fail(laterError.message);
  if (!later) {
    const { error: typeError } = await supabase.from("exercise_types").update({ status }).eq("id", set.exercise_type_id);
    if (typeError) fail(typeError.message);
  }

  let title = set.title?.trim();
  if (!title) {
    const { count } = await supabase
      .from("practice_sets")
      .select("id", { count: "exact", head: true })
      .eq("exercise_type_id", set.exercise_type_id)
      .lte("created_at", set.created_at);
    title = practiceSetTitle({ title: null }, Math.max(count ?? 1, 1));
  }
  return { id: set.id as string, title, typeId: set.exercise_type_id as string, score: input.nota, typeStatus: status, typeUpdated: !later };
}

/** Historial de tandas de un tipo, con lo fallado, para preparar la siguiente. */
export async function practiceHistory(supabase: Db, typeId: string) {
  const { data: sets } = await supabase.from("practice_sets").select("*").eq("exercise_type_id", typeId).order("created_at");
  const list = (sets ?? []) as PracticeSet[];
  const { data: items } = list.length
    ? await supabase.from("practice_items").select("*").in("set_id", list.map((s) => s.id)).order("position")
    : { data: [] };
  const rows = (items ?? []) as PracticeItem[];
  return list.map((s, index) => {
    const own = rows.filter((i) => i.set_id === s.id);
    // Un examen no tiene aciertos: lleva la nota que puso Claude y sus comentarios (spec 019).
    if (s.mode === "examen") {
      return {
        id: s.id,
        titulo: practiceSetTitle(s, index + 1),
        fecha: s.created_at.slice(0, 10),
        modalidad: s.mode,
        terminada: Boolean(s.finished_at),
        total: own.length,
        corregida: Boolean(s.corrected_at),
        nota: s.score === null ? null : Number(s.score),
        comentario: s.feedback,
        ejercicios: own.map((i) => ({ id: i.id, enunciado: i.question, comentario: i.feedback })),
      };
    }
    return {
      id: s.id,
      titulo: practiceSetTitle(s, index + 1),
      fecha: s.created_at.slice(0, 10),
      modalidad: s.mode,
      terminada: Boolean(s.finished_at),
      aciertos: own.filter((i) => i.correct).length,
      total: own.length,
      falladas: own
        .filter((i) => i.correct === false)
        .map((i) => ({
          enunciado: i.question,
          ...(i.options && { marcada: i.chosen_option !== null ? i.options[i.chosen_option] : null, correcta: i.options[i.correct_option ?? 0] }),
        })),
      sin_responder: own.filter((i) => i.correct === null).length,
    };
  });
}
