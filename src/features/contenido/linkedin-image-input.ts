// Imágenes de LinkedIn (spec 024): lo que Claude puede pedir. Siempre salen en vertical (1080×1350) con la misma
// plantilla; Claude elige el tipo y pone el contenido, no el diseño. Puro (sin servidor).
import { z } from "zod";
import ICONS from "./linkedin-icons.json";

export const IMAGE_WIDTH = 1080;
export const IMAGE_HEIGHT = 1350;

/** Fotos de `assets/linkedin/fotos` (origen y licencia en su CREDITOS.md). */
export const PHOTOS = {
  escritorio: "mesa de noche con código en pantalla y luz roja y azul",
  terminal: "editor y terminal con código",
  monitores: "puesto de trabajo con dos monitores y silla",
  cuaderno: "cuaderno en blanco y bolígrafo sobre madera",
  codigo: "código en una pantalla oscura",
  "codigo-color": "código de colores en primer plano",
  pantalla: "monitor con código desenfocado",
  datos: "portátil con un panel de gráficas",
  biblioteca: "estantería llena de libros",
  libro: "cuaderno abierto en una mesa junto a la ventana",
  boligrafo: "bolígrafo sobre un cuaderno cerrado",
  carretera: "carretera con curva en un bosque de otoño",
  cruce: "cruce de autopistas visto desde arriba",
  mesa: "mesa de restaurante con bebidas",
  pizarra: "pizarra con la carta de un bar y bombillas",
  taller: "mecánico de espaldas arreglando un coche en su taller",
  herramientas: "banco de herramientas de un taller",
  tarta: "tarta de colores en capas",
  bizcocho: "bizcocho cortado en un plato",
  cupcake: "magdalena con crema",
  cafe: "café con un trozo de bizcocho",
} as const;
export type PhotoName = keyof typeof PHOTOS;
export type IconName = keyof typeof ICONS;

export const TONES = ["celeste", "ambar", "rojo", "verde"] as const;
export type Tone = (typeof TONES)[number];

const line = (max: number) => z.string().trim().min(1).max(max);
const photo = z.enum(Object.keys(PHOTOS) as [PhotoName, ...PhotoName[]]);
const icon = z.enum(Object.keys(ICONS) as [IconName, ...IconName[]]);
const tone = z.enum(TONES).describe("celeste (normal o bien), verde (correcto), ambar (dudoso) o rojo (mal)");
const titular = line(90).describe("El gancho en grande: una frase corta, de 3 a 9 palabras");
const apoyo = line(170).optional().describe("Una frase debajo del titular que da el contexto");

export const LinkedinImageInput = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("foto"), titular, apoyo, foto: photo }),
  z.object({
    tipo: z.literal("lista"),
    titular,
    foto: photo.optional().describe("Foto de cabecera; con más de 4 filas o con detalles, mejor sin ella"),
    filas: z
      .array(
        z.object({
          texto: line(60),
          detalle: line(80).optional(),
          valor: line(12).optional().describe("Cifra corta a la derecha"),
          icono: icon,
          tono: tone.optional(),
        }),
      )
      .min(2)
      .max(5),
  }),
  z.object({
    tipo: z.literal("comparacion"),
    titular,
    apoyo,
    lados: z
      .array(z.object({ etiqueta: line(60), cifra: line(16).describe("El dato en enorme: «5,6», «9.550 €»"), nota: line(80).optional(), icono: icon.optional(), tono: tone }))
      .length(2),
  }),
  z.object({
    tipo: z.literal("barras"),
    titular,
    apoyo,
    barras: z.array(z.object({ etiqueta: line(60), valor: z.number().positive(), texto: line(16).describe("El valor tal como se lee: «20 %»"), tono: tone })).min(2).max(4),
  }),
  z.object({
    tipo: z.literal("intervalos"),
    titular,
    apoyo,
    filas: z
      .array(
        z
          .object({
            nombre: line(50),
            desde: z.number(),
            hasta: z.number().optional().describe("Sin él, el intervalo llega a infinito"),
            media: z.number().optional(),
            referencia: z.number().default(0).describe("El valor con el que se compara (línea roja)"),
            veredicto: line(50).optional(),
            tono: tone,
          })
          .refine((row) => row.hasta === undefined || row.hasta > row.desde, "El intervalo está al revés: «hasta» debe ser mayor que «desde»"),
      )
      .min(1)
      .max(2),
  }),
  z.object({
    tipo: z.literal("proporcion"),
    titular,
    apoyo,
    total: z.number().int().min(2).max(20),
    marcados: z.number().int().min(1).max(19),
    icono: icon,
    tono: tone,
    leyenda: line(60).describe("Qué son los marcados: «alerta real»"),
    resto: line(60).describe("Qué son los demás: «falsas alarmas»"),
  }).refine((d) => d.marcados < d.total, "Los marcados deben ser menos que el total"),
  z.object({
    tipo: z.literal("cifra"),
    titular,
    apoyo,
    cifra: line(26).describe("Un número o una fórmula corta, en enorme"),
    foto: photo.optional(),
    tono: tone.optional(),
  }),
  z.object({ tipo: z.literal("dibujo"), titular: titular.optional(), apoyo }),
]);
export type LinkedinImageInput = z.infer<typeof LinkedinImageInput>;

/** «carretera (carretera con curva…), …»: el catálogo, para la descripción de la herramienta. */
export const photoCatalog = Object.entries(PHOTOS)
  .map(([name, what]) => `${name} (${what})`)
  .join(", ");
