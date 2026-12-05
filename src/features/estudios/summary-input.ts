// Resumen del tema (spec 011): lo que se acepta al guardarlo. Puro (sin servidor): lo usan la acción, el MCP y los tests.
import { z } from "zod";

/** Tope del resumen, en caracteres tras quitar los espacios de los extremos (DP-12). */
export const MAX_SUMMARY = 50_000;

export const SummaryInput = z
  .string()
  .trim()
  .min(1, "El resumen está vacío")
  .max(MAX_SUMMARY, "El resumen es demasiado largo (máx. 50 000 caracteres)");
