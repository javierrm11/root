// STUB de la spec 013 (paso de tests): textos del contrato y esquema sin implementar.
import { z } from "zod";

export const RESUME_FOLDER = "curriculum";
export const NO_RESUME = "No hay currículum subido";
export const NOT_PDF = "El CV tiene que ser un PDF";
export const UNREADABLE_PDF = "No se ha podido abrir el PDF";

export const ResumeAdviceInput = z.object({ tipo: z.string(), titulo: z.string(), texto: z.string() }).transform((value) => {
  if (value) throw new Error("no implementado");
  return value;
});
