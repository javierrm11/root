// Reconciliación de la edición de una tanda (spec 012, §2.3): qué se conserva, qué se recalcula y qué se borra.
// Puro: sin `server-only` ni base de datos, para usarlo desde `practice.ts` y desde los tests.
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";
import type { PracticeItem } from "@/lib/types";
import { PracticeItemInput, PracticeTitleInput, checkItems, itemFields, type ItemFields } from "./practice-input";

export const MAX_EDIT_ITEMS = 15;

export const PracticeEditItemInput = PracticeItemInput.extend({
  id: z.string().uuid().optional().describe("El id que devuelve ver_practica. Sin id, el ejercicio es nuevo"),
});
export const PracticeEditInput = z.object({
  titulo: PracticeTitleInput.optional(),
  ejercicios: z.array(PracticeEditItemInput).min(1).max(MAX_EDIT_ITEMS).optional(),
});
export type PracticeEditInput = z.infer<typeof PracticeEditInput>;

export type ExistingItem = Pick<PracticeItem, "id" | "question" | "options" | "correct_option" | "chosen_option" | "correct">;

export type PracticeEditPlan = {
  updates: Array<{ id: string; fields: ItemFields & { chosen_option?: null; correct?: boolean | null; answered_at?: null } }>;
  inserts: ItemFields[];
  deletes: string[];
  /** Ids cuya respuesta se borra (también están en `updates`). */
  resets: string[];
  /** `correct` de cada ejercicio tras editar, en el orden nuevo. */
  answers: Array<boolean | null>;
};

/** Mismas opciones, elemento a elemento (`null` es igual a `null`). */
function sameOptions(a: string[] | null, b: string[] | null): boolean {
  if (a === null || b === null) return a === b;
  return a.length === b.length && a.every((option, i) => option === b[i]);
}

/** Qué hacer con cada ejercicio al editar una tanda, o el error. */
export function planPracticeEdit(
  mode: PracticeMode,
  existing: ExistingItem[],
  incoming: Array<z.infer<typeof PracticeEditItemInput>>,
): PracticeEditPlan | { error: string } {
  const invalid = checkItems(mode, incoming);
  if (invalid) return { error: invalid };

  const byId = new Map(existing.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const plan: PracticeEditPlan = { updates: [], inserts: [], deletes: [], resets: [], answers: [] };

  for (const [position, item] of incoming.entries()) {
    const fields = itemFields(mode, item, position);

    if (item.id === undefined) {
      plan.inserts.push(fields);
      plan.answers.push(null);
      continue;
    }

    const current = byId.get(item.id);
    if (!current) return { error: `El ejercicio ${position + 1} lleva un id que no es de esta tanda` };
    if (seen.has(item.id)) return { error: `El ejercicio ${position + 1} repite el id de otro ejercicio` };
    seen.add(item.id);

    // Otro enunciado u otras opciones: es otro ejercicio, así que se borra la respuesta.
    if (current.question !== fields.question || !sameOptions(current.options, fields.options)) {
      plan.updates.push({ id: item.id, fields: { ...fields, chosen_option: null, correct: null, answered_at: null } });
      plan.resets.push(item.id);
      plan.answers.push(null);
      continue;
    }

    // Solo cambia la correcta y ya estaba respondido: se recalcula el acierto con lo que marcó.
    if (current.correct_option !== fields.correct_option && current.chosen_option !== null) {
      const correct = current.chosen_option === fields.correct_option;
      plan.updates.push({ id: item.id, fields: { ...fields, correct } });
      plan.answers.push(correct);
      continue;
    }

    // Lo demás (pista, solución, resultado…) no toca la respuesta.
    plan.updates.push({ id: item.id, fields });
    plan.answers.push(current.correct);
  }

  plan.deletes = existing.filter((item) => !seen.has(item.id)).map((item) => item.id);
  return plan;
}

export type EditOutcome = { kind: "abierta" } | { kind: "terminada"; correct: number; total: number } | { kind: "reabierta" };

/** Si la tanda sigue terminada (con su nota nueva) o se reabre. */
export function editOutcome(answers: Array<boolean | null>, wasFinished: boolean): EditOutcome {
  if (!wasFinished) return { kind: "abierta" };
  if (answers.some((answer) => answer === null)) return { kind: "reabierta" };
  return { kind: "terminada", correct: answers.filter((answer) => answer === true).length, total: answers.length };
}

/** Error al editar un examen que ya está corregido (spec 019): la nota y los comentarios dejarían de corresponder al examen. */
export const EXAM_CORRECTED_ERROR = "La tanda ya está corregida: crea otra";
