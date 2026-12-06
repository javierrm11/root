// STUB (spec 012, paso de tests): firmas del plan, sin implementar. T5a lo implementa de verdad.
// Puro: sin `server-only`.
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";
import type { PracticeItem } from "@/lib/types";
import { PracticeItemInput, PracticeTitleInput, type ItemFields } from "./practice-input";

export const PracticeEditItemInput = PracticeItemInput.extend({ id: z.string().uuid().optional() });
/** STUB: sin los límites de 1 a 15 ejercicios todavía. */
export const PracticeEditInput = z.object({
  titulo: PracticeTitleInput.optional(),
  ejercicios: z.array(PracticeEditItemInput).optional(),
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

/** Qué hacer con cada ejercicio al editar una tanda, o el error. */
export function planPracticeEdit(
  mode: PracticeMode,
  existing: ExistingItem[],
  incoming: Array<z.infer<typeof PracticeEditItemInput>>,
): PracticeEditPlan | { error: string } {
  void mode;
  void existing;
  void incoming;
  throw new Error("no implementado");
}

export type EditOutcome = { kind: "abierta" } | { kind: "terminada"; correct: number; total: number } | { kind: "reabierta" };

/** Si la tanda sigue terminada (con su nota nueva) o se reabre. */
export function editOutcome(answers: Array<boolean | null>, wasFinished: boolean): EditOutcome {
  void answers;
  void wasFinished;
  throw new Error("no implementado");
}
