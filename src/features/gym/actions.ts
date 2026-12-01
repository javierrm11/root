"use server";

import { redirect } from "next/navigation";
import { invalid, mutate, upsert } from "@/lib/actions";
import { PHOTO_ANGLES, SET_KINDS, keysOf, type SetKind } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { oneOf, optInt, optNumber, optText, text, uploadedFile } from "@/lib/form";
import { removeRowFile } from "@/lib/storage";
import type { Db } from "@/lib/supabase/server";
import type { RoutineSet, WorkoutSet } from "@/lib/types";
import { readSetRows, repsTarget } from "./logic";

/** Busca un ejercicio por nombre o lo crea. */
async function exerciseId(supabase: Db, name: string) {
  const { data } = await supabase.from("exercises").select("id").ilike("name", name).maybeSingle();
  if (data) return data.id as string;
  const { data: created, error } = await supabase.from("exercises").insert({ name }).select("id").single();
  if (error) throw new Error(error.message);
  return created.id as string;
}

// ─── Rutinas ────────────────────────────────────────────────────────
export async function saveRoutine(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const name = text(fd, "name");
    if (!name) return invalid("Ponle un nombre a la rutina");
    const weekdays = fd.getAll("weekdays").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    return upsert(supabase, "routines", id, { name, weekdays, notes: optText(fd, "notes") });
  });
}

/** Añade un ejercicio a la rutina con su plan serie a serie (hoja con `set_weight`, `set_reps` y `set_kind`). */
export async function addRoutineExercise(routineId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const name = text(fd, "name");
    if (!name) return invalid("Escribe el ejercicio");
    const parsed = readSetRows(fd);
    if ("error" in parsed) return invalid(parsed.error);
    const { count } = await supabase.from("routine_exercises").select("id", { count: "exact", head: true }).eq("routine_id", routineId);
    const { data: item, error } = await supabase
      .from("routine_exercises")
      .insert({ routine_id: routineId, exercise_id: await exerciseId(supabase, name), position: count ?? 0, rest_s: optInt(fd, "rest_s") })
      .select("id")
      .single();
    if (error) return { error };
    const sets = await supabase.from("routine_sets").insert(parsed.rows.map((row, i) => ({ ...row, routine_exercise_id: item.id, set_no: i + 1 })));
    // Sin series el ejercicio no sirve: si fallan, no se queda a medias.
    if (sets.error) await supabase.from("routine_exercises").delete().eq("id", item.id);
    return sets;
  });
}

/** Cambia el plan de un ejercicio de la rutina: sus series (se reemplazan por las de la hoja) y su descanso. */
export async function saveRoutineExercise(id: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const parsed = readSetRows(fd);
    if ("error" in parsed) return invalid(parsed.error);
    // Las claves foráneas no pasan por RLS: se comprueba que el ejercicio es tuyo antes de escribirle series.
    const { data: item } = await supabase.from("routine_exercises").select("id").eq("id", id).maybeSingle();
    if (!item) return invalid("Ese ejercicio ya no existe");
    const rows = parsed.rows.map((row, i) => ({ ...row, routine_exercise_id: id, set_no: i + 1 }));
    // Primero se escribe lo nuevo y después se quita lo que sobra: si algo falla, no se pierde el plan.
    const saved = await supabase.from("routine_sets").upsert(rows, { onConflict: "routine_exercise_id,set_no" });
    if (saved.error) return saved;
    const trimmed = await supabase.from("routine_sets").delete().eq("routine_exercise_id", id).gt("set_no", rows.length);
    if (trimmed.error) return trimmed;
    return supabase.from("routine_exercises").update({ rest_s: optInt(fd, "rest_s") }).eq("id", id);
  });
}

// ─── Entrenos ───────────────────────────────────────────────────────
/**
 * Empieza un entreno: copia las series del plan de la rutina.
 * Peso: el de la rutina y, si está vacío, el de la última vez de esa serie.
 * Repeticiones: las de la rutina (en un rango, la primera) y, con «fallo», las de la última vez.
 */
export async function startWorkout(routineId: string | null) {
  let workoutId: string | null = null;
  const result = await mutate(async ({ supabase }) => {
    const { data: workout, error } = await supabase.from("workouts").insert({ routine_id: routineId, day: todayISO() }).select("id").single();
    if (error) return { error };
    workoutId = workout.id;
    if (!routineId) return;

    const { data: items } = await supabase.from("routine_exercises").select("id, exercise_id").eq("routine_id", routineId).order("position");
    const itemIds = (items ?? []).map((i) => i.id);
    const exerciseIds = (items ?? []).map((i) => i.exercise_id);
    const { data: plan } = itemIds.length
      ? await supabase.from("routine_sets").select("*").in("routine_exercise_id", itemIds).order("set_no")
      : { data: [] as RoutineSet[] };
    const { data: history } = exerciseIds.length
      ? await supabase.from("workout_sets").select("exercise_id, set_no, weight_kg, reps, created_at").in("exercise_id", exerciseIds).eq("done", true).order("created_at", { ascending: false }).limit(200)
      : { data: [] as Array<Pick<WorkoutSet, "exercise_id" | "set_no" | "weight_kg" | "reps">> };

    const rows = (items ?? []).flatMap((item) =>
      (plan ?? [])
        .filter((p) => p.routine_exercise_id === item.id)
        .map((p, i) => {
          const last = history?.find((h) => h.exercise_id === item.exercise_id && h.set_no === i + 1);
          return {
            workout_id: workout.id,
            exercise_id: item.exercise_id,
            set_no: i + 1,
            weight_kg: p.weight_kg ?? last?.weight_kg ?? null,
            reps: repsTarget(p.reps) ?? last?.reps ?? null,
            kind: p.kind,
            target_reps: p.reps,
          };
        }),
    );
    if (rows.length) return supabase.from("workout_sets").insert(rows);
  });
  if (result?.error || !workoutId) return result;
  redirect(`/gym/entreno/${workoutId}`);
}

/** Guarda una serie mientras entrenas (sin refrescar la pantalla). */
export async function saveSet(id: string, weight: number | null, reps: number | null, done: boolean, kind?: SetKind) {
  const fields = { weight_kg: weight, reps, done, ...(kind && keysOf(SET_KINDS).includes(kind) ? { kind } : {}) };
  return mutate(({ supabase }) => supabase.from("workout_sets").update(fields).eq("id", id), { refreshRoute: false });
}

export async function addSet(workoutId: string, exerciseIdValue: string) {
  return mutate(async ({ supabase }) => {
    const { data } = await supabase.from("workout_sets").select("set_no, weight_kg, reps, kind").eq("workout_id", workoutId).eq("exercise_id", exerciseIdValue).order("set_no", { ascending: false }).limit(1);
    const last = data?.[0];
    return supabase.from("workout_sets").insert({ workout_id: workoutId, exercise_id: exerciseIdValue, set_no: (last?.set_no ?? 0) + 1, weight_kg: last?.weight_kg ?? null, reps: last?.reps ?? null, kind: last?.kind ?? "normal" });
  });
}

/** Quita una serie del entreno y renumera las demás de ese ejercicio (1, 2, 3…). */
export async function deleteSet(id: string) {
  return mutate(async ({ supabase }) => {
    const { data: set, error } = await supabase.from("workout_sets").select("workout_id, exercise_id").eq("id", id).maybeSingle();
    if (error) return { error };
    if (!set) return invalid("Esa serie ya no existe");
    const removed = await supabase.from("workout_sets").delete().eq("id", id);
    if (removed.error) return removed;
    const { data: rest, error: readError } = await supabase.from("workout_sets").select("id, set_no").eq("workout_id", set.workout_id).eq("exercise_id", set.exercise_id).order("set_no");
    if (readError) return { error: readError };
    for (const [i, row] of (rest ?? []).entries()) {
      if (row.set_no === i + 1) continue;
      const renumbered = await supabase.from("workout_sets").update({ set_no: i + 1 }).eq("id", row.id);
      if (renumbered.error) return renumbered;
    }
  });
}

export async function addWorkoutExercise(workoutId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const name = text(fd, "title");
    if (!name) return invalid("Escribe el ejercicio");
    return supabase.from("workout_sets").insert({ workout_id: workoutId, exercise_id: await exerciseId(supabase, name), set_no: 1 });
  });
}

export async function finishWorkout(id: string) {
  const result = await mutate(({ supabase }) => supabase.from("workouts").update({ finished_at: new Date().toISOString() }).eq("id", id));
  if (result?.error) return result;
  redirect("/gym");
}

export async function deleteWorkout(id: string) {
  const result = await mutate(({ supabase }) => supabase.from("workouts").delete().eq("id", id));
  if (result?.error) return result;
  redirect("/gym");
}

// ─── Cuerpo ─────────────────────────────────────────────────────────
export async function logBody(fd: FormData) {
  return mutate(({ supabase }) => {
    const fields = {
      weight_kg: optNumber(fd, "weight_kg"),
      chest_cm: optNumber(fd, "chest_cm"),
      waist_cm: optNumber(fd, "waist_cm"),
      arm_cm: optNumber(fd, "arm_cm"),
    };
    if (Object.values(fields).every((v) => v === null)) return invalid("Apunta al menos un dato");
    return supabase.from("body_metrics").insert({ day: text(fd, "day") || todayISO(), ...fields });
  });
}

export async function addPhoto(fd: FormData) {
  return mutate(({ supabase, userId }) => {
    const file = uploadedFile(fd, userId);
    if (!file) return invalid("Elige una foto");
    return supabase.from("progress_photos").insert({
      day: text(fd, "day") || todayISO(),
      angle: oneOf(fd, "angle", keysOf(PHOTO_ANGLES), "frente"),
      storage_path: file.path,
    });
  });
}

export async function deletePhoto(id: string) {
  return mutate(async ({ supabase }) => {
    await removeRowFile(supabase, "progress_photos", id, "storage_path");
    return supabase.from("progress_photos").delete().eq("id", id);
  });
}
