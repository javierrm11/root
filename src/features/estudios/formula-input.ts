// Fórmulas del tema (spec 014): lo que se acepta al guardar una fórmula y cómo se limpia y se compara. Puro.
import { z } from "zod";

export const FormulaInput = z.object({
  titulo: z.string().trim().min(1, "Escribe el título").max(120, "El título es demasiado largo (máx. 120 letras)"),
  formula: z.string().trim().min(1, "Escribe la fórmula").max(2000, "La fórmula es demasiado larga (máx. 2 000 letras)"),
  explicacion: z.string().trim().max(600, "La explicación es demasiado larga (máx. 600 letras)").optional(),
});

/** Una fórmula de `guardar_formulas_tema`: con `id` edita esa fórmula; sin ella, crea una nueva. */
export const FormulaItem = FormulaInput.extend({ id: z.string().uuid().optional() });

export type FormulaItemValue = z.infer<typeof FormulaItem>;

/** Quita los $ o $$ de los extremos y los espacios: lo que se guarda es el LaTeX a pelo. */
export function cleanFormula(text: string): string {
  return text.trim().replace(/^\$+/, "").replace(/\$+$/, "").trim();
}

/** Clave para detectar repetidas: sin $, sin espacios y en minúsculas. */
export function formulaKey(text: string): string {
  return text.replace(/\$/g, "").replace(/\s+/g, "").toLowerCase();
}
