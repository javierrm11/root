// Ideas y guion de TikTok (spec 025): lo que se acepta de Claude. Puro (sin servidor).
import { z } from "zod";
import { VIDEO_FORMATS, VIDEO_SHOTS, keysOf } from "@/lib/constants";
import type { VideoScene } from "@/lib/types";

/** Ideas que se proponen para cada día de vídeo. */
export const IDEAS_PER_DAY = 5;
/** TikTok no admite más de 5 hashtags por vídeo. */
export const HASHTAGS = 5;
/** Tope de la descripción con sus hashtags. */
export const MAX_CAPTION = 2200;
/** Tope de `videos.duration_s`. */
export const MAX_SECONDS = 600;

/** Para comparar títulos: sin mayúsculas, tildes ni signos. */
export const titleKey = (title: string) =>
  title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const short = (max: number, name: string) =>
  z.string().trim().min(1, `Falta ${name}`).max(max, `Demasiado largo: ${name} (máx. ${max} letras)`);

export const VideoIdeaInput = z.object({
  titulo: short(160, "el título de la idea").describe("De qué va el vídeo, concreto"),
  gancho: short(300, "el gancho").describe("La frase exacta de los 3 primeros segundos"),
  formato: z.enum(keysOf(VIDEO_FORMATS)),
  por_que: short(400, "por qué esta idea").describe("Por qué puede funcionar ahora y para quién es, en una o dos frases"),
});

export const VideoIdeasInput = z
  .array(VideoIdeaInput)
  .length(IDEAS_PER_DAY, `Tienen que ser ${IDEAS_PER_DAY} ideas`)
  .refine((ideas) => new Set(ideas.map((i) => titleKey(i.titulo))).size === ideas.length, "Hay ideas repetidas");
export type VideoIdeasInput = z.infer<typeof VideoIdeasInput>;

const SceneInput = z.object({
  titulo: short(80, "el nombre de la parte").describe("«Gancho», «El problema», «Demo», «Cierre»…"),
  segundos: z.number().int().min(1).max(120).describe("Cuánto dura esta parte"),
  plano: z.enum(keysOf(VIDEO_SHOTS)).describe("camara: el usuario hablando a cámara; pantalla: grabación del ordenador; recurso: otra cosa (manos, imagen, objeto)"),
  dices: z.string().trim().max(1200, "Lo que se dice en una parte es demasiado largo (máx. 1200 letras)").default("").describe("El texto literal que se dice, con lenguaje hablado. Vacío si no se habla"),
  se_ve: short(600, "lo que se ve").describe("Qué se graba exactamente: encuadre y gesto, o qué abrir, escribir y enseñar en la pantalla"),
  texto_pantalla: z.string().trim().max(200, "El texto en pantalla es demasiado largo (máx. 200 letras)").optional().describe("Rótulo corto que se pone encima al editar"),
  nota: z.string().trim().max(300, "La nota es demasiado larga (máx. 300 letras)").optional().describe("Consejo para grabar o editar esta parte (corte, zoom, tono)"),
});

/** «#IA», «IA» o « ia » valen: se guarda con una sola almohadilla. */
const Hashtag = z
  .string()
  .trim()
  .transform((tag) => tag.replace(/^#+/, ""))
  .pipe(z.string().regex(/^[\p{L}\p{N}_]{2,50}$/u, "Un hashtag solo lleva letras, números y _"))
  .transform((tag) => `#${tag}`);

/** Lo que se pega en TikTok. */
export const captionText = (caption: string | null, hashtags: string | null) => [caption, hashtags].filter(Boolean).join("\n\n");

export const VideoScriptInput = z
  .object({
    id: z.string().uuid().describe("El id del vídeo (ver_tiktok o contenido)"),
    titulo: short(160, "el título").optional().describe("Solo si hay que cambiar el título del vídeo"),
    partes: z.array(SceneInput).min(2, "El guion necesita al menos 2 partes").max(15, "Demasiadas partes (máx. 15)").describe("El vídeo entero, en orden, del gancho al cierre"),
    preparar: z.array(short(200, "lo que hay que preparar")).max(12, "Demasiadas cosas que preparar (máx. 12)").default([]).describe("Lo que tener listo antes de grabar: programas, pestañas, código, objetos, ajustes"),
    descripcion: short(MAX_CAPTION, "la descripción")
      .refine((text) => !/(^|\s)#[\p{L}\p{N}_]/u.test(text), "Los hashtags van en su campo, no en la descripción")
      .describe("La descripción de TikTok, lista para pegar y sin hashtags"),
    hashtags: z
      .array(Hashtag)
      .length(HASHTAGS, `Tienen que ser ${HASHTAGS} hashtags`)
      .refine((tags) => new Set(tags.map((t) => t.toLowerCase())).size === tags.length, "Hay hashtags repetidos"),
    sonido: z.string().trim().max(200, "El sonido es demasiado largo (máx. 200 letras)").optional().describe("Sonido o música recomendada, y a qué volumen"),
  })
  .superRefine((script, ctx) => {
    if (script.partes.reduce((total, p) => total + p.segundos, 0) > MAX_SECONDS) {
      ctx.addIssue({ code: "custom", message: "El vídeo pasa de 10 minutos", path: ["partes"] });
    }
    if (!script.partes.some((p) => p.dices)) ctx.addIssue({ code: "custom", message: "Falta lo que se dice en el vídeo", path: ["partes"] });
    if (captionText(script.descripcion, script.hashtags.join(" ")).length > MAX_CAPTION) {
      ctx.addIssue({ code: "custom", message: `La descripción con los hashtags pasa de ${MAX_CAPTION} letras`, path: ["descripcion"] });
    }
  });
export type VideoScriptInput = z.input<typeof VideoScriptInput>;

/** Las partes tal como se guardan en `videos.scenes`. */
export const toScenes = (parts: z.output<typeof VideoScriptInput>["partes"]): VideoScene[] =>
  parts.map((p) => ({
    title: p.titulo,
    seconds: p.segundos,
    shot: p.plano,
    say: p.dices,
    visual: p.se_ve,
    text: p.texto_pantalla || null,
    tip: p.nota || null,
  }));

/** Y tal como las lee Claude, con los mismos nombres con los que las guarda. */
export const fromScenes = (scenes: VideoScene[]) =>
  scenes.map((s) => ({
    titulo: s.title,
    segundos: s.seconds,
    plano: s.shot,
    dices: s.say,
    se_ve: s.visual,
    ...(s.text ? { texto_pantalla: s.text } : {}),
    ...(s.tip ? { nota: s.tip } : {}),
  }));
