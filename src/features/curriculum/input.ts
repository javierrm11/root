// Currículum (spec 013): constantes, mensajes y esquema de las recomendaciones. Puro: lo usan la app y el MCP.
import { z } from "zod";
import { RESUME_ADVICE_KINDS, keysOf } from "@/lib/constants";

/** Carpeta del CV dentro de la del usuario en Storage: {user_id}/curriculum/. */
export const RESUME_FOLDER = "curriculum";

export const NO_RESUME = "No hay currículum subido";
export const NOT_PDF = "El CV tiene que ser un PDF";
export const UNREADABLE_PDF = "No se ha podido abrir el PDF";

/** Recomendación que guarda Claude. Los límites coinciden con los `check` de `resume_advice`. */
export const ResumeAdviceInput = z.object({
  tipo: z.enum(keysOf(RESUME_ADVICE_KINDS)),
  titulo: z
    .string()
    .trim()
    .min(1, "Ponle un título a la recomendación")
    .max(120, "El título es demasiado largo (máx. 120 letras)"),
  texto: z
    .string()
    .trim()
    .min(1, "La recomendación está vacía")
    .max(30_000, "La recomendación es demasiado larga (máx. 30 000 letras)"),
});
