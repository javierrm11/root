// STUB del tester (spec 016): firmas mínimas para que los tests compilen y fallen por «no implementado».
// T1 lo sustituye entero con las reglas de la spec (§2.5). No es código de producción.
import { z } from "zod";

const pending = (): never => {
  throw new Error("no implementado");
};

export type JobOfferInput = {
  titulo: string;
  empresa: string;
  fuente: string;
  url?: string;
  ubicacion?: string;
  salario?: string;
  descripcion?: string;
  contacto?: string;
  publicada?: string;
};
export const JobOfferInput: z.ZodType<JobOfferInput> = z.custom<JobOfferInput>(pending);

export type JobOffersInput = { ofertas: JobOfferInput[] };
export const JobOffersInput: z.ZodType<JobOffersInput> = z.custom<JobOffersInput>(pending);

export type MatchInput = {
  id: string;
  encaje: number;
  veredicto: string;
  resumen: string;
  cuadra: string[];
  falta: Array<{ texto: string; gravedad: string }>;
  no_cuadra: string[];
  consejo?: string;
};
export const MatchInput: z.ZodType<MatchInput> = z.custom<MatchInput>(pending);

export type CvInput = {
  nombre: string;
  titular?: string;
  contacto: string[];
  resumen?: string;
  experiencia?: Array<{ puesto: string; empresa: string; periodo: string; puntos: string[] }>;
  proyectos?: Array<{ nombre: string; descripcion: string; tecnologias: string[] }>;
  formacion?: Array<{ titulo: string; centro: string; periodo: string }>;
  habilidades?: Array<{ grupo: string; items: string[] }>;
  idiomas?: string[];
};
export const CvInput: z.ZodType<CvInput> = z.custom<CvInput>(pending);

/** La URL sin parámetros de rastreo ni «#», con el dominio en minúsculas y sin barra final. */
export function normalizeUrl(_url: string): string {
  return pending();
}

/** Clave para no repetir ofertas: la URL normalizada o, sin ella, empresa + título + fuente sin tildes ni espacios de más. */
export function offerKey(_offer: Pick<JobOfferInput, "titulo" | "empresa" | "fuente" | "url">): string {
  return pending();
}
