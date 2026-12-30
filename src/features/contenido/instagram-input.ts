// Publicaciones de Instagram para vender (spec 026): qué se acepta de Claude y qué tiene que saber de la oferta.
// Puro (sin servidor).
import { z } from "zod";
import { INSTAGRAM_SERVICES, keysOf } from "@/lib/constants";
import { LinkedinImageInput } from "./linkedin-image-input";
import { isRealDay, normalizePostText } from "./linkedin-input";

/** Diapositivas de un carrusel. */
export const MAX_SLIDES = 10;
export const MAX_BODY = 2200;
export const MAX_HASHTAGS = 5;

const line = (max: number) => z.string().trim().min(1).max(max);
const titular = line(90).describe("El gancho en grande: una frase corta, de 3 a 9 palabras");

/** Una conversación de ejemplo por WhatsApp: siempre sale con el rótulo «Ejemplo». */
const Chat = z.object({
  tipo: z.literal("chat"),
  titular,
  negocio: line(32).describe("Nombre genérico: «Tu taller», «Tu clínica». Nunca una empresa real"),
  mensajes: z
    .array(z.object({ de: z.enum(["cliente", "asistente"]), texto: line(130), hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() }))
    .min(2)
    .max(5),
});
/** Cómo se trabaja, paso a paso, con números. */
const Steps = z.object({ tipo: z.literal("pasos"), titular, pasos: z.array(z.object({ texto: line(60), detalle: line(90).optional() })).min(2).max(4) });
/** La última diapositiva: qué ofrece y cómo pedirlo. */
const Closing = z.object({
  tipo: z.literal("cierre"),
  titular: line(60).default("Auditoría gratis"),
  puntos: z.array(line(70)).min(2).max(3).describe("Qué se lleva quien la pide"),
  accion: line(48).default("Escríbeme AUDITORÍA"),
  nota: line(60).default("Por mensaje directo, sin compromiso"),
});

// Las de LinkedIn que sirven para vender (sin intervalos estadísticos ni dibujos libres).
const [photo, list, compare, bars, , proportion, figure] = LinkedinImageInput.options;
export const SlideInput = z.discriminatedUnion("tipo", [photo, list, compare, bars, proportion, figure, Chat, Steps, Closing]);
export type SlideInput = z.infer<typeof SlideInput>;
export type SalesSlide = Extract<SlideInput, { tipo: "chat" | "pasos" | "cierre" }>;

export const hashtagsIn = (text: string) => text.match(/(?<=^|\s)#[\p{L}\p{N}_]+/gu) ?? [];

const Body = z
  .string()
  .max(20_000, "El texto es demasiado largo (máx. 2200 letras)")
  .transform(normalizePostText)
  .pipe(z.string().min(1, "Escribe el texto del post").max(MAX_BODY, "El texto es demasiado largo (máx. 2200 letras)"))
  .refine((text) => hashtagsIn(text).length <= MAX_HASHTAGS, `Demasiados hashtags (máx. ${MAX_HASHTAGS})`);

const REQUIRED = {
  titulo: "Ponle un título al post",
  servicio: "Di qué servicio vende",
  texto: "Escribe el texto del post",
  diapositivas: "Faltan las imágenes (diapositivas)",
  dia: "Elige el día",
  hora: "Elige la hora",
} as const;

export const InstagramPostInput = z
  .object({
    id: z.string().uuid().optional().describe("Con id edita ese post (manda solo lo que cambia); sin id crea uno nuevo"),
    titulo: z.string().trim().min(1, "Ponle un título al post").max(120, "El título es demasiado largo (máx. 120 letras)").optional().describe("Para reconocerlo en la lista (no se publica)"),
    servicio: z.enum(keysOf(INSTAGRAM_SERVICES)).optional().describe("Qué vende: citas (citas por WhatsApp con IA), automatizar, webs, medida (programas a medida) o general"),
    texto: Body.optional().describe("El texto completo y listo para publicar, con una línea en blanco entre párrafos y de 3 a 5 hashtags al final"),
    diapositivas: z
      .array(z.object({ imagen: SlideInput, descripcion: z.string().trim().min(1, "Describe cada imagen").max(300, "La descripción de una imagen es demasiado larga (máx. 300 letras)").describe("Texto alternativo") }))
      .min(1, "Hace falta al menos una imagen")
      .max(MAX_SLIDES, `Como mucho ${MAX_SLIDES} imágenes`)
      .optional()
      .describe("Una imagen o un carrusel, en orden. Al editar sustituyen a todas las que había"),
    dia: z.string().refine(isRealDay, "El día debe ser una fecha real YYYY-MM-DD").optional().describe("Día recomendado YYYY-MM-DD, hoy o posterior"),
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora debe ser HH:MM (24 h)").optional().describe("Hora recomendada HH:MM (24 h)"),
    motivo: z.string().trim().max(300, "El motivo es demasiado largo (máx. 300 letras)").optional().describe("Por qué ese día, esa hora y ese enfoque"),
  })
  .superRefine((post, ctx) => {
    if (post.id) return;
    for (const [field, message] of Object.entries(REQUIRED)) {
      if (post[field as keyof typeof REQUIRED] === undefined) ctx.addIssue({ code: "custom", message, path: [field] });
    }
  });
export type InstagramPostInput = z.input<typeof InstagramPostInput>;

/** La oferta del dueño, tal como la decidió (30 dic 2026). Claude la lee en ver_posts_instagram antes de escribir. */
export const SALES_BRIEF = {
  quien: "Javier Ruiz Molero (javierm.dev), marca personal: habla en primera persona del singular («yo»), nunca «nosotros» ni «nuestro equipo».",
  vende: [
    "citas: asistente con IA que contesta el WhatsApp de un negocio y da las citas solo (CitasWassap)",
    "automatizar: quitar tareas a mano con IA (mensajes, presupuestos, facturas, correos)",
    "webs: páginas y tiendas online, con reservas o venta",
    "medida: programas y paneles internos hechos para una empresa",
  ],
  clientes: "Pymes en general: dueños ocupados que no saben de tecnología. Se les habla de su día a día (tiempo, llamadas perdidas, clientes que no vuelven), sin tecnicismos.",
  oferta: "Auditoría gratis: mira qué hacen a mano y les da tres mejoras en una página. Se pide escribiendo AUDITORÍA por mensaje directo.",
  pruebas: "Lo único demostrable: la demo de citas por WhatsApp, que funciona, y sus proyectos propios. Aún no tiene clientes que se puedan citar.",
  prohibido: [
    "inventar clientes, testimonios, resultados, cifras o años de experiencia",
    "prometer resultados garantizados",
    "dar precios",
    "presentar un ejemplo como si fuera un caso real: se dice que es un ejemplo",
    "nombrar o criticar a otras empresas",
  ],
} as const;
