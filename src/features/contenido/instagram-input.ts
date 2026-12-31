// Publicaciones de Instagram para vender (spec 026): qué se acepta de Claude y qué tiene que saber de la oferta.
// Puro (sin servidor).
import { z } from "zod";
import { INSTAGRAM_SERVICES, keysOf } from "@/lib/constants";
import { PHOTOS, type IconName, type PhotoName } from "./linkedin-image-input";
import ICONS from "./linkedin-icons.json";
import { isRealDay, normalizePostText } from "./linkedin-input";

/** Diapositivas de un carrusel. */
export const MAX_SLIDES = 10;
export const MAX_BODY = 2200;
export const MAX_HASHTAGS = 5;
/** Colores de la web de ejemplo que sale en el móvil. */
export const WEB_COLORS = ["azul", "rosa", "verde", "naranja", "negro"] as const;

const line = (max: number) => z.string().trim().min(1).max(max);
const titular = line(60).describe("Una frase corta, de 3 a 8 palabras");
const destacado = line(30).optional().describe("Una o dos palabras del titular, copiadas tal cual: salen en color");
const photo = z.enum(Object.keys(PHOTOS) as [PhotoName, ...PhotoName[]]);
const icon = z.enum(Object.keys(ICONS) as [IconName, ...IconName[]]);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("10:24").describe("La hora que marca el móvil, HH:MM");
const estado = z.enum(["bien", "mal", "normal"]).default("normal").describe("Color del dato: bien (verde), mal (rojo) o normal");
const negocio = line(24).describe("Nombre genérico: «Tu taller», «Tu clínica». Nunca una empresa real");

/** Lo que se ve dentro del móvil. root le pone siempre el rótulo «Ejemplo». */
const Screen = z.discriminatedUnion("vista", [
  z.object({
    vista: z.literal("busqueda"),
    hora,
    consulta: line(28).describe("Lo que escribe el cliente en el buscador"),
    resultados: z.array(z.object({ nombre: line(24), detalle: line(34), estado })).min(2).max(3),
  }),
  z.object({ vista: z.literal("ficha"), hora, negocio, faltan: z.array(line(18)).min(2).max(3).describe("Datos que salen como «No disponible»: Horario, Precios, Web") }),
  z.object({
    vista: z.literal("web"),
    hora,
    foto: photo,
    titulo: line(34),
    detalle: line(48),
    boton: line(24),
    fotos: z.array(photo).max(2).default([]).describe("Dos fotos pequeñas debajo, distintas de la grande"),
    color: z.enum(WEB_COLORS).default("azul").describe("Color de la marca de ejemplo"),
  }),
  z.object({
    vista: z.literal("chat"),
    hora,
    negocio,
    mensajes: z.array(z.object({ de: z.enum(["cliente", "asistente"]), texto: line(90) })).min(2).max(4),
  }),
  z.object({
    vista: z.literal("panel"),
    hora,
    titulo: line(26).describe("«Citas de hoy», «Facturas de la semana»"),
    filas: z.array(z.object({ texto: line(22), detalle: line(26).optional(), valor: line(9).optional().describe("Una hora o un estado corto"), estado })).min(2).max(4),
  }),
]);
export type Screen = z.infer<typeof Screen>;

export const SlideInput = z
  .discriminatedUnion("tipo", [
    z.object({
      tipo: z.literal("portada"),
      titular,
      destacado,
      etiqueta: line(28).optional().describe("De qué va, en una pastilla: «Webs para negocios»"),
      pantalla: Screen.optional().describe("Lo normal: un móvil que asoma por abajo"),
      foto: photo.optional().describe("En vez de pantalla: foto a toda la imagen, para variar uno de cada tres posts"),
    }),
    z.object({
      tipo: z.literal("pantalla"),
      titular,
      destacado,
      pantalla: Screen,
      notas: z.array(line(44)).min(1).max(3).describe("Frases cortas al lado del móvil"),
      tono: z.enum(["normal", "mal"]).default("normal").describe("mal: la última nota sale en rojo, para contar lo que se pierde"),
    }),
    z.object({
      tipo: z.literal("aviso"),
      titular,
      destacado,
      foto: photo,
      aviso: z.object({ titulo: line(34), lineas: z.array(line(42)).min(1).max(2), icono: icon.default("bell") }).describe("El aviso que le llega al dueño"),
      pie: line(70).optional(),
    }),
    z.object({
      tipo: z.literal("lista"),
      titular,
      destacado,
      filas: z.array(z.object({ texto: line(40), detalle: line(48).optional(), icono: icon })).min(2).max(4),
    }),
    z.object({
      tipo: z.literal("comparacion"),
      titular,
      destacado,
      antes: z.object({ etiqueta: line(18).default("Hoy"), puntos: z.array(line(44)).min(2).max(3) }),
      despues: z.object({ etiqueta: line(18), puntos: z.array(line(44)).min(2).max(3) }),
    }),
    z.object({
      tipo: z.literal("pasos"),
      titular,
      destacado,
      pasos: z
        .array(z.object({ texto: line(30), detalle: line(44).optional(), muestra: line(18).optional().describe("Un ejemplo de ese paso, en una pastilla: «¿Abrís el sábado?»"), foto: photo.optional().describe("En vez de la muestra") }))
        .min(2)
        .max(3),
    }),
    z.object({
      tipo: z.literal("cierre"),
      titular: titular.default("¿Qué le falta a tu negocio?"),
      destacado,
      apoyo: line(110).default("Te lo digo gratis: tres mejoras, en una página y sin tecnicismos."),
      palabra: line(14).default("AUDITORÍA").describe("La palabra que tienen que escribir por mensaje directo"),
      nota: line(60).default("Escríbeme esa palabra y te contesto yo."),
    }),
  ])
  .superRefine((slide, ctx) => {
    const fail = (message: string, path: string) => ctx.addIssue({ code: "custom", message, path: [path] });
    if (slide.destacado && !slide.titular.includes(slide.destacado)) fail(`El destacado «${slide.destacado}» no está en el titular: cópialo tal cual`, "destacado");
    if (slide.tipo === "portada" && Boolean(slide.pantalla) === Boolean(slide.foto)) fail("La portada lleva una pantalla o una foto: una de las dos", "pantalla");
  });
export type SlideInput = z.infer<typeof SlideInput>;

/** Las que solo llevan texto: más de dos seguidas y el carrusel se vuelve un documento. */
const TEXT_ONLY: Array<SlideInput["tipo"]> = ["lista", "comparacion", "pasos"];

/** El orden que hace que todos los carruseles se vean igual de cuidados. Devuelve qué falla, o null. */
export function slideOrderError(types: Array<SlideInput["tipo"]>): string | null {
  if (types.length === 1) return ["portada", "pantalla", "aviso"].includes(types[0]) ? null : "Una imagen suelta tiene que ser portada, pantalla o aviso";
  if (types[0] !== "portada" || types.lastIndexOf("portada") > 0) return "El carrusel empieza con la portada, y solo hay una";
  if (types.at(-1) !== "cierre" || types.indexOf("cierre") < types.length - 1) return "El carrusel termina con el cierre, y solo hay uno";
  if (!types.some((t) => t === "pantalla" || t === "aviso")) return "Falta enseñar algo: pon al menos una diapositiva de pantalla o de aviso";
  if (types.some((_, i) => i >= 2 && types.slice(i - 2, i + 1).every((t) => TEXT_ONLY.includes(t)))) return "Hay tres diapositivas seguidas solo con texto: pon una pantalla o un aviso en medio";
  return null;
}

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
      .superRefine((slides, ctx) => {
        const message = slideOrderError(slides.map((s) => s.imagen.tipo));
        if (message) ctx.addIssue({ code: "custom", message });
      })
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
