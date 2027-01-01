// Imágenes de LinkedIn (specs 024 y 028): lo que Claude puede pedir. Siempre en vertical (1080×1350) y con cinco diseños
// que se alternan; Claude elige el diseño y pone el contenido. Las fotos y los iconos son los de Instagram. Puro.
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
const titular = line(50).describe("El gancho en grande: de 3 a 8 palabras");
const message = z.object({ de: z.enum(["yo", "ia"]), texto: line(60) });
const chat = z.object({ titulo: line(24), mensajes: z.array(message).min(1).max(6) });
const node = (max: number) => z.object({ texto: line(max), detalle: line(30).optional() });

/** Los cinco diseños (spec 028). Los tipos son los de `DESIGNS`. */
export const LinkedinImageInput = z.discriminatedUnion("tipo", [
  z
    .object({
      tipo: z.literal("cambio"),
      archivo: line(28).describe("Nombre del archivo de la cabecera: «contexto.md»"),
      seccion: line(34).optional().describe("Línea gris de arriba: «cómo trabajo con la IA»"),
      antes: line(50).describe("Lo que se quita, en rojo"),
      despues: line(50).describe("Lo que se pone, en verde"),
      nota: line(60).optional().describe("Una frase debajo que lo remata"),
    })
    .describe("Un cambio de código gigante: una línea que se quita y otra que se pone"),
  z
    .object({
      tipo: z.literal("esquema"),
      titular,
      archivo: line(24).describe("Nombre del archivo o de la pieza que se explica"),
      bloques: z
        .array(
          z.object({
            titulo: line(22).describe("Primera línea del bloque, como en el archivo: «# Arrancar»"),
            lineas: z.array(line(24)).min(1).max(2),
            etiqueta: line(34).describe("Qué es ese trozo, en palabras llanas"),
          }),
        )
        .min(3)
        .max(4),
    })
    .describe("Un archivo por dentro: 3 o 4 trozos de colores con su explicación al lado"),
  z
    .object({
      tipo: z.literal("chats"),
      izquierda: chat.describe("El chat malo o el de antes"),
      derecha: chat.describe("El chat bueno o el de ahora"),
      remate: line(30).optional().describe("Frase final debajo del chat de la derecha"),
    })
    .refine((d) => d.izquierda.mensajes.length + d.derecha.mensajes.length >= 5, "Los chats quedan vacíos: entre los dos tienen que sumar 5 mensajes o más")
    .describe("Dos conversaciones con la IA, una al lado de la otra. Entre las dos, 5 mensajes o más"),
  z
    .object({
      tipo: z.literal("editor"),
      titular: line(60).describe("El gancho en grande: de 4 a 9 palabras"),
      archivos: z.array(line(16)).min(3).max(6).describe("Árbol de archivos de la izquierda"),
      abierto: line(16).describe("El archivo abierto: uno de la lista"),
      lineas: z
        .array(z.string().max(34).transform((text) => text.trimEnd()))
        .min(6)
        .max(10)
        .describe("Lo que se lee en el archivo. Las que empiezan por «#» o «//» salen de color; lo que va entre `comillas invertidas` se resalta; una vacía deja un hueco"),
    })
    .refine((d) => d.archivos.includes(d.abierto), "«abierto» tiene que ser uno de los archivos de la lista"),
  z
    .object({
      tipo: z.literal("mapa"),
      titular,
      entradas: z.array(node(18)).min(1).max(3).optional().describe("Lo que llega al centro. Mejor sin «aparte»: con las dos filas el texto sale pequeño"),
      centro: node(18),
      destinos: z.array(node(18)).min(2).max(3).describe("A dónde va"),
      aparte: z.object({ rotulo: line(40), destinos: z.array(node(18)).min(2).max(3) }).optional().describe("Otra fila debajo, para los que son distintos"),
    })
    .describe("Una pieza en el centro y flechas a lo que conecta"),
]);
export type LinkedinImageInput = z.infer<typeof LinkedinImageInput>;

/** «carretera (carretera con curva…), …»: el catálogo, para la descripción de la herramienta. */
export const photoCatalog = Object.entries(PHOTOS)
  .map(([name, what]) => `${name} (${what})`)
  .join(", ");
