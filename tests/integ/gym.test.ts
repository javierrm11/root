// Gym: plan serie a serie en la rutina, entreno con ese plan, y añadir y quitar series (spec 009, CA-3 a CA-10).
// Las Server Actions corren dentro de runAsUser, la sesión sin cookies del MCP y el cron.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addRoutineExercise, addSet, deleteSet, saveRoutine, saveRoutineExercise, saveSet, startWorkout } from "@/features/gym/actions";
import { exerciseRecord } from "@/features/gym/queries";
import { runAsUser } from "@/lib/supabase/owner";
import { form } from "../support/next";
import { createTestUser, deleteTestUser, type TestUser } from "../support/users";

let a: TestUser;
let b: TestUser;
beforeAll(async () => {
  [a, b] = await Promise.all([createTestUser("gym-a"), createTestUser("gym-b")]);
});
afterAll(async () => {
  await Promise.all([deleteTestUser(a), deleteTestUser(b)]);
});

const as = <T>(user: TestUser, fn: () => Promise<T>) => runAsUser(user.email, fn);
type Row = [weight: string, reps: string, kind?: string];

/** La hoja de un ejercicio de rutina: nombre, descanso y una fila por serie. */
function sheet(rows: Row[], extra: Record<string, string> = {}) {
  const fd = form(extra);
  for (const [weight, reps, kind] of rows) {
    fd.append("set_weight", weight);
    fd.append("set_reps", reps);
    fd.append("set_kind", kind ?? "normal");
  }
  return fd;
}

const plan = async (user: TestUser, itemId: string) =>
  ((await user.db.from("routine_sets").select("set_no, weight_kg, reps, kind").eq("routine_exercise_id", itemId).order("set_no")).data ?? []).map((s) => ({
    ...s,
    weight_kg: s.weight_kg === null ? null : Number(s.weight_kg),
  }));

const sets = async (user: TestUser, workoutId: string, exerciseId?: string) => {
  let query = user.db.from("workout_sets").select("id, exercise_id, set_no, weight_kg, reps, kind, target_reps, done").eq("workout_id", workoutId);
  if (exerciseId) query = query.eq("exercise_id", exerciseId);
  return ((await query.order("set_no")).data ?? []).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) }));
};

/** Empieza un entreno y devuelve su id (startWorkout termina con un redirect, que lanza). */
async function start(user: TestUser, routineId: string | null) {
  const before = new Set(((await user.db.from("workouts").select("id")).data ?? []).map((w) => w.id));
  await as(user, () => startWorkout(routineId)).catch(() => undefined);
  const after = ((await user.db.from("workouts").select("id")).data ?? []).map((w) => w.id);
  const created = after.filter((id) => !before.has(id));
  expect(created).toHaveLength(1);
  return created[0] as string;
}

let routineId: string;
let itemId: string;
let exerciseId: string;

describe("plan de la rutina serie a serie", () => {
  it("CA-3: un ejercicio con series distintas guarda una fila por serie, en orden", async () => {
    expect(await as(a, () => saveRoutine(null, form({ name: "Pierna" })))).toBeUndefined();
    routineId = (await a.db.from("routines").select("id").eq("name", "Pierna").single()).data!.id;

    const rows: Row[] = [["60", "10"], ["", "6-8"], ["", "fallo"], ["40,5", "12", "calentamiento"]];
    expect(await as(a, () => addRoutineExercise(routineId, sheet(rows, { name: "Sentadilla", rest_s: "90" })))).toBeUndefined();
    const item = (await a.db.from("routine_exercises").select("id, exercise_id, rest_s").eq("routine_id", routineId).single()).data!;
    itemId = item.id;
    exerciseId = item.exercise_id;
    expect(item.rest_s).toBe(90);
    expect(await plan(a, itemId)).toEqual([
      { set_no: 1, weight_kg: 60, reps: "10", kind: "normal" },
      { set_no: 2, weight_kg: null, reps: "6-8", kind: "normal" },
      { set_no: 3, weight_kg: null, reps: "fallo", kind: "normal" },
      { set_no: 4, weight_kg: 40.5, reps: "12", kind: "calentamiento" },
    ]);
  });

  it("CA-3: sin series o con repeticiones raras no guarda nada", async () => {
    expect(await as(a, () => addRoutineExercise(routineId, sheet([], { name: "Remo" })))).toEqual({ error: "Añade al menos una serie" });
    const bad = await as(a, () => addRoutineExercise(routineId, sheet([["60", "diez"]], { name: "Remo" })));
    expect(bad?.error).toContain("serie 1");
    expect((await a.db.from("routine_exercises").select("id").eq("routine_id", routineId)).data).toHaveLength(1);
  });

  it("CA-4: editar cambia una, quita otra y añade una, sin series huérfanas", async () => {
    const rows: Row[] = [["62,5", "8"], ["", "fallo"], ["70", "5"]]; // cambia la 1.ª, la 2.ª y la 3.ª pasan a ser la «fallo» y una nueva
    expect(await as(a, () => saveRoutineExercise(itemId, sheet(rows, { rest_s: "120" })))).toBeUndefined();
    expect(await plan(a, itemId)).toEqual([
      { set_no: 1, weight_kg: 62.5, reps: "8", kind: "normal" },
      { set_no: 2, weight_kg: null, reps: "fallo", kind: "normal" },
      { set_no: 3, weight_kg: 70, reps: "5", kind: "normal" },
    ]);
    expect((await a.db.from("routine_exercises").select("rest_s").eq("id", itemId).single()).data!.rest_s).toBe(120);

    expect(await as(a, () => saveRoutineExercise(itemId, sheet([["60", "10"], ["", "6-8"], ["", "fallo"], ["40,5", "12", "calentamiento"]], { rest_s: "90" })))).toBeUndefined();
    expect(await plan(a, itemId)).toHaveLength(4);
  });

  it("CA-5: otro usuario no lo ve ni lo cambia", async () => {
    expect((await b.db.from("routine_sets").select("id")).data).toEqual([]);
    const before = await plan(a, itemId);
    const result = await as(b, () => saveRoutineExercise(itemId, sheet([["1", "1"]])));
    expect(result?.error).toBeTruthy();
    expect(await plan(a, itemId)).toEqual(before);
  });
});

describe("entreno con ese plan", () => {
  it("CA-7: un entreno sin rutina no crea series", async () => {
    const free = await start(a, null);
    expect(await sets(a, free)).toEqual([]);
  });

  let workoutId: string;

  it("CA-6: copia el plan; el peso es el de la rutina y, si falta, el de la última vez", async () => {
    // Historial: un entreno terminado con la serie 1 a 99 kg (la rutina manda), la 2 a 55 × 7 y la 3 a 50 × 5.
    const past = (await a.db.from("workouts").insert({ day: "2026-11-01", finished_at: "2026-11-01T10:00:00Z" }).select("id").single()).data!.id;
    await a.db.from("workout_sets").insert([
      { workout_id: past, exercise_id: exerciseId, set_no: 1, weight_kg: 99, reps: 9, done: true },
      { workout_id: past, exercise_id: exerciseId, set_no: 2, weight_kg: 55, reps: 7, done: true },
      { workout_id: past, exercise_id: exerciseId, set_no: 3, weight_kg: 50, reps: 5, done: true },
    ]);

    workoutId = await start(a, routineId);
    expect((await sets(a, workoutId)).map(({ set_no, weight_kg, reps, kind, target_reps }) => ({ set_no, weight_kg, reps, kind, target_reps }))).toEqual([
      { set_no: 1, weight_kg: 60, reps: 10, kind: "normal", target_reps: "10" },
      { set_no: 2, weight_kg: 55, reps: 6, kind: "normal", target_reps: "6-8" },
      { set_no: 3, weight_kg: 50, reps: 5, kind: "normal", target_reps: "fallo" },
      { set_no: 4, weight_kg: 40.5, reps: 12, kind: "calentamiento", target_reps: "12" },
    ]);
  });

  it("CA-8: añadir una serie copia peso, repeticiones y tipo de la última", async () => {
    expect(await as(a, () => addSet(workoutId, exerciseId))).toBeUndefined();
    const all = await sets(a, workoutId, exerciseId);
    expect(all).toHaveLength(5);
    expect(all[4]).toMatchObject({ set_no: 5, weight_kg: 40.5, reps: 12, kind: "calentamiento" });
  });

  it("CA-9: quitar una serie renumera las demás y no toca las de otro usuario", async () => {
    const mine = await sets(a, workoutId, exerciseId);
    const bWorkout = (await b.db.from("workouts").insert({ day: "2026-11-02" }).select("id").single()).data!.id;
    const bExercise = (await b.db.from("exercises").insert({ name: "Press" }).select("id").single()).data!.id;
    await b.db.from("workout_sets").insert([1, 2, 3].map((n) => ({ workout_id: bWorkout, exercise_id: bExercise, set_no: n })));

    // B no puede quitar una serie de A
    expect(await as(b, () => deleteSet(mine[1].id))).toEqual({ error: "Esa serie ya no existe" });
    expect(await sets(a, workoutId, exerciseId)).toHaveLength(5);

    expect(await as(a, () => deleteSet(mine[1].id))).toBeUndefined();
    const left = await sets(a, workoutId, exerciseId);
    expect(left.map((s) => s.set_no)).toEqual([1, 2, 3, 4]);
    expect(left.map((s) => s.weight_kg)).toEqual([60, 50, 40.5, 40.5]); // la que era la 3 ahora es la 2
    expect(await sets(b, bWorkout)).toHaveLength(3);
  });

  it("CA-10: el calentamiento no cuenta para el récord del ejercicio", async () => {
    const [first, , , warm] = await sets(a, workoutId, exerciseId);
    expect(await as(a, () => saveSet(first.id, 100, 5, true, "normal"))).toBeUndefined();
    expect(await as(a, () => saveSet(warm.id, 200, 5, true, "calentamiento"))).toBeUndefined();
    expect(await as(a, () => exerciseRecord(exerciseId))).toBe(100);
    expect(await as(a, () => saveSet(warm.id, 200, 5, true, "normal"))).toBeUndefined();
    expect(await as(a, () => exerciseRecord(exerciseId))).toBe(200);
  });
});
