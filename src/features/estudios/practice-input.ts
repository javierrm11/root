// Esquemas y reglas puras de una tanda (spec 012): ejercicios, título y fuente del método.
// Puro: sin `server-only`, para usarlo desde `practice.ts`, `practice-edit.ts` y los tests.
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";

// Los esquemas usan nombres en español porque son los que ve Claude.
export const PracticeItemInput = z.object({
  enunciado: z.string().min(1).describe("Markdown; fórmulas en LaTeX con $…$"),
  opciones: z.array(z.string().min(1)).min(2).max(6).optional().describe("Solo en test: las opciones, sin letras delante"),
  correcta: z.number().int().min(0).optional().describe("Solo en test: índice (desde 0) de la opción correcta"),
  resultado: z.string().optional().describe("Solo en desarrollo: el resultado final, para comprobarlo rápido"),
  pista: z.string().optional().describe("Una pista que ayude sin dar la solución"),
  solucion: z.string().min(1).describe("Solución paso a paso en Markdown"),
});
export type PracticeItemInput = z.infer<typeof PracticeItemInput>;

export const MAX_SET_TITLE = 120;
export const PracticeTitleInput = z
  .string()
  .trim()
  .min(1, "Ponle un título a la tanda")
  .max(MAX_SET_TITLE, `El título es demasiado largo (máx. ${MAX_SET_TITLE} letras)`);

export const MAX_GUIDE_SOURCE = 300;
export const GuideSourceInput = z
  .string()
  .trim()
  .max(MAX_GUIDE_SOURCE, `La fuente es demasiado larga (máx. ${MAX_GUIDE_SOURCE} letras)`);
export const GUIDE_SOURCE_REQUIRED = "Indica la fuente: el archivo y la página donde la profesora explica el método";

/** Primer error de los ejercicios de una tanda, o null. */
export function checkItems(mode: PracticeMode, items: PracticeItemInput[]): string | null {
  if (!items.length) return "La tanda no tiene ejercicios";
  if (mode === "test") {
    for (const [i, item] of items.entries()) {
      if (!item.opciones || item.correcta === undefined || item.correcta >= item.opciones.length)
        return `El ejercicio ${i + 1} es de test: necesita opciones y el índice de la correcta`;
    }
  }
  return null;
}

export type ItemFields = {
  position: number;
  question: string;
  options: string[] | null;
  correct_option: number | null;
  answer: string | null;
  hint: string | null;
  solution: string;
};

/** Las columnas de `practice_items` de un ejercicio de entrada. */
export function itemFields(mode: PracticeMode, item: PracticeItemInput, position: number): ItemFields {
  return {
    position,
    question: item.enunciado,
    options: mode === "test" ? (item.opciones ?? null) : null,
    correct_option: mode === "test" ? (item.correcta ?? null) : null,
    answer: mode === "desarrollo" ? (item.resultado ?? null) : null,
    hint: item.pista ?? null,
    solution: item.solucion,
  };
}

// STUB del tester (spec 019): lo implementa T1. Valida la corrección de un examen que guarda Claude.
export const PracticeCorrectionInput = z
  .object({
    practice_set_id: z.string(),
    nota: z.number(),
    comentario: z.string(),
    ejercicios: z.array(z.object({ id: z.string(), comentario: z.string() })).optional(),
  })
  .superRefine(() => {
    throw new Error("no implementado");
  });
