// Reglas del gym, puras.
import { SET_KINDS, keysOf, type SetKind } from "@/lib/constants";
import { plural } from "@/lib/format";
import type { WorkoutSet } from "@/lib/types";

export const MAX_SETS = 20;
const MAX_REPS = 200;
const MAX_KG = 9999.99;

/** Una serie del plan de un ejercicio de rutina (como se guarda en `routine_sets`). */
export type PlanSet = { weight_kg: number | string | null; reps: string; kind: SetKind };

/** 1RM estimado (fórmula de Epley). */
export const estimatedMax = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

/** Primer número de "6-8" o "8"; "fallo" → null. */
export const repsTarget = (reps: string) => {
  const n = parseInt(reps, 10);
  return Number.isFinite(n) ? n : null;
};

/**
 * Repeticiones de una serie del plan: «10», «6-8» o «fallo». Vacío = «8».
 * Devuelve null si no es ninguna de esas.
 */
export function normalizeReps(raw: string) {
  const value = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!value) return "8";
  if (value === "fallo") return value;
  const single = /^(\d{1,3})$/.exec(value);
  if (single) {
    const n = Number(single[1]);
    return n >= 1 && n <= MAX_REPS ? String(n) : null;
  }
  const range = /^(\d{1,3})-(\d{1,3})$/.exec(value);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    return from >= 1 && from <= to && to <= MAX_REPS ? `${from}-${to}` : null;
  }
  return null;
}

/**
 * Lee las series de la hoja de un ejercicio (campos repetidos `set_weight`, `set_reps` y `set_kind`).
 * Peso vacío = peso corporal; repeticiones vacías = «8»; de 1 a 20 series.
 */
export function readSetRows(fd: FormData): { rows: PlanSet[] } | { error: string } {
  const weights = fd.getAll("set_weight");
  const reps = fd.getAll("set_reps");
  const kinds = fd.getAll("set_kind");
  const count = weights.length;
  if (count < 1) return { error: "Añade al menos una serie" };
  if (count > MAX_SETS) return { error: `Como mucho ${MAX_SETS} series` };
  const rows: PlanSet[] = [];
  for (let i = 0; i < count; i++) {
    const rawWeight = String(weights[i] ?? "").trim().replace(",", ".");
    const weight = rawWeight ? Number(rawWeight) : null;
    if (weight !== null && (!Number.isFinite(weight) || weight < 0 || weight > MAX_KG)) return { error: `Peso no válido en la serie ${i + 1}` };
    const normalized = normalizeReps(String(reps[i] ?? ""));
    if (!normalized) return { error: `Repeticiones no válidas en la serie ${i + 1}: usa «10», «6-8» o «fallo»` };
    const kind = String(kinds[i] ?? "");
    rows.push({ weight_kg: weight, reps: normalized, kind: (keysOf(SET_KINDS) as string[]).includes(kind) ? (kind as SetKind) : "normal" });
  }
  return { rows };
}

const kgText = (kg: number | string) => Number(kg).toLocaleString("es-ES", { maximumFractionDigits: 1 });

/** «60 × 10», «PC × 12» o «40 × 10 (cal.)» */
export const formatPlanSet = (set: PlanSet) =>
  `${set.weight_kg === null || set.weight_kg === "" ? "PC" : kgText(set.weight_kg)} × ${set.reps}${set.kind === "calentamiento" ? " (cal.)" : ""}`;

/**
 * Plan de un ejercicio en una línea: «3 × 8» si todas las series son iguales y sin peso,
 * «3 × 8 · 60 kg» si todas llevan el mismo peso, y serie a serie si son distintas.
 */
export function summarizePlan(sets: PlanSet[]) {
  if (!sets.length) return "Sin series";
  const first = sets[0];
  const same = sets.every((s) => s.reps === first.reps && s.kind === "normal" && first.kind === "normal" && Number(s.weight_kg ?? -1) === Number(first.weight_kg ?? -1));
  if (same) return `${sets.length} × ${first.reps}${first.weight_kg === null ? "" : ` · ${kgText(first.weight_kg)} kg`}`;
  return `${plural(sets.length, "serie")} · ${sets.map(formatPlanSet).join(", ")}`;
}

/** El plan de un ejercicio como lo lee Claude por MCP. */
export const planForClaude = (sets: Array<PlanSet & { set_no: number }>) => ({
  resumen: summarizePlan(sets),
  series: sets.map((s) => ({ serie: s.set_no, kg: s.weight_kg === null ? null : Number(s.weight_kg), reps: s.reps, tipo: s.kind })),
});

export const formatKg = (kg: number) => `${kg.toLocaleString("es-ES", { maximumFractionDigits: 1 })} kg`;

/** "82,5 × 6" o "PC × 12" (peso corporal). */
export const formatSet = (set: Pick<WorkoutSet, "weight_kg" | "reps">) =>
  `${set.weight_kg ? Number(set.weight_kg).toLocaleString("es-ES", { maximumFractionDigits: 1 }) : "PC"} × ${set.reps ?? "–"}`;

/** Mejor serie hecha (por 1RM estimado) de una lista. El calentamiento no cuenta. */
export function bestSet(sets: WorkoutSet[]) {
  let best: { set: WorkoutSet; max: number } | null = null;
  for (const set of sets) {
    if (!set.done || set.kind === "calentamiento" || !set.weight_kg || !set.reps) continue;
    const max = estimatedMax(Number(set.weight_kg), set.reps);
    if (!best || max > best.max) best = { set, max };
  }
  return best;
}
