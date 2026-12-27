// Esquemas y reglas puras de una tanda (spec 012): ejercicios, título y fuente del método.
// Puro: sin `server-only`, para usarlo desde `practice.ts`, `practice-edit.ts` y los tests.
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";

// Los esquemas usan nombres en español porque son los que ve Claude.
export const PracticeItemInput = z.object({
  enunciado: z.string().min(1).describe("Markdown; fórmulas en LaTeX con $…$"),
  opciones: z.array(z.string().min(1)).min(2).max(6).optional().describe("Solo en test: las opciones, sin letras delante. En un examen no se admiten"),
  correcta: z.number().int().min(0).optional().describe("Solo en test: índice (desde 0) de la opción correcta"),
  resultado: z.string().optional().describe("Solo en desarrollo: el resultado final, para comprobarlo rápido. En un examen no se admite"),
  pista: z.string().optional().describe("Una pista que ayude sin dar la solución"),
  solucion: z
    .string()
    .min(1)
    .describe("Solución paso a paso en Markdown. En un examen: los criterios de puntuación y la solución según el profesor (la app no los enseña)"),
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
  if (mode === "examen") {
    for (const [i, item] of items.entries()) {
      if (!item.solucion?.trim())
        return `El ejercicio ${i + 1} es de examen: necesita los criterios de puntuación y la solución del profesor en «solucion»`;
      if (item.opciones !== undefined || item.correcta !== undefined || item.resultado !== undefined)
        return `El ejercicio ${i + 1} es de examen: no lleva opciones, opción correcta ni resultado`;
    }
  }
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

/** Nota de un examen: de 0 a 10, a 1 decimal. */
const roundScore = (n: number) => Math.round(n * 10) / 10;

export const MAX_GRADE_COMMENT = 4000;
export const MAX_GRADE_ITEM_COMMENT = 1500;

/** Corrección de un examen que guarda Claude (spec 019): nota sobre 10 y comentarios. */
export const PracticeCorrectionInput = z.object({
  practice_set_id: z.string().uuid("La id de la tanda no es válida").describe("Id de la tanda de examen (la da ver_practica)"),
  nota: z
    .number()
    .min(0, "La nota va de 0 a 10")
    .max(10, "La nota va de 0 a 10")
    .transform(roundScore)
    .describe("Nota sobre 10, de 0 a 10 (se redondea a 1 decimal)"),
  comentario: z
    .string()
    .min(1, "Escribe el comentario general")
    .max(MAX_GRADE_COMMENT, `El comentario general es demasiado largo (máx. ${MAX_GRADE_COMMENT} letras)`)
    .describe("Comentario general: qué está bien, qué falla y por qué la nota"),
  ejercicios: z
    .array(
      z.object({
        id: z.string().uuid("La id del ejercicio no es válida").describe("Id del ejercicio (la da ver_practica)"),
        comentario: z
          .string()
          .min(1, "Escribe el comentario del ejercicio")
          .max(MAX_GRADE_ITEM_COMMENT, `El comentario de un ejercicio es demasiado largo (máx. ${MAX_GRADE_ITEM_COMMENT} letras)`),
      }),
    )
    .optional()
    .refine((list) => !list || new Set(list.map((e) => e.id)).size === list.length, "Hay ejercicios repetidos en la corrección")
    .describe("Un comentario por ejercicio (sin repetir ids). Los ejercicios que no cites quedan sin comentario"),
});
export type PracticeCorrectionInput = z.infer<typeof PracticeCorrectionInput>;
