// STUB (spec 012, paso de tests): firmas del plan, sin implementar. T1 lo implementa de verdad y
// `practice.ts` pasa a reexportar `PracticeItemInput` desde aquí.
// Puro: sin `server-only`, para usarlo desde `practice-edit.ts` y desde los tests.
import { z } from "zod";
import type { PracticeMode } from "@/lib/constants";

// Copia de lo que hoy hay en practice.ts (en T1 se MUEVE, no se duplica).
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
/** STUB: sin las reglas todavía (recortar, 1–120 letras y sus mensajes). */
export const PracticeTitleInput = z.string();

export const MAX_GUIDE_SOURCE = 300;
/** STUB: sin las reglas todavía (recortar, máx. 300 letras y su mensaje). */
export const GuideSourceInput = z.string();
export const GUIDE_SOURCE_REQUIRED = "Indica la fuente: el archivo y la página donde la profesora explica el método";

/** Primer error de los ejercicios de una tanda, o null. */
export function checkItems(mode: PracticeMode, items: PracticeItemInput[]): string | null {
  void mode;
  void items;
  throw new Error("no implementado");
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
  void mode;
  void item;
  void position;
  throw new Error("no implementado");
}
