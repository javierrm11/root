// Lo que Claude puede mandar a Contactos por MCP (spec 022). Puro: lo comparten la herramienta y la acción.
import { z } from "zod";
import { CONTACT_KINDS, keysOf } from "@/lib/constants";
import { CONTACT_STAGES } from "./contacts";

const STAGE_HELP = keysOf(CONTACT_KINDS)
  .map((kind) => `${kind}: ${CONTACT_STAGES[kind].map((s) => s.key).join(", ")}`)
  .join(" · ");

export const ContactInput = z.object({
  id: z.uuid().optional().describe("Para editar uno que ya existe (sale de ver_contactos)"),
  nombre: z.string().trim().min(1).max(160).optional().describe("Obligatorio si no hay id"),
  tipo: z.enum(keysOf(CONTACT_KINDS)).optional().describe("«venta» (por defecto) o «trabajo»"),
  fase: z.string().max(40).optional().describe(`Fase según el tipo. ${STAGE_HELP}`),
  telefono: z.string().trim().max(40).optional(),
  web: z.string().trim().max(300).regex(/^https?:\/\//).optional().describe("Empieza por http:// o https://"),
  proxima_llamada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().describe("YYYY-MM-DD; null para quitarla"),
  nota: z.string().trim().min(1).max(6000).optional().describe("Se añade debajo de las notas que ya hay, sin borrarlas"),
  llamada_hecha: z.boolean().optional().describe("true para apuntar una llamada hecha hoy"),
});

export const ContactsInput = z.array(ContactInput).min(1).max(30);
