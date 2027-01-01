// Imágenes de LinkedIn (spec 028): los cinco diseños se dibujan en 1080×1350, también con los textos al máximo, y qué se
// rechaza. Con VER_IMAGENES=<carpeta> se guardan para mirarlas.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DESIGNS, LOOKS } from "./linkedin-design";
import { drawLinkedinImage, OWNER_SIGNATURE } from "./linkedin-image";
import { LinkedinImageInput, PHOTOS } from "./linkedin-image-input";
import { LinkedinPostInput } from "./linkedin-input";

const id = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
/** Texto de `max` letras con palabras normales. */
const long = (max: number) => "Explicarle el proyecto entero cada mañana a la herramienta nueva".slice(0, max).trim().padEnd(max, "s");

const samples = [
  { tipo: "cambio", archivo: "contexto.md", seccion: "cómo trabajo con la IA", antes: "Explicarle el proyecto en cada chat", despues: "Escribirlo una vez en el repo", nota: "Se llama AGENTS.md" },
  {
    tipo: "esquema",
    titular: "Qué va dentro de un AGENTS.md",
    archivo: "AGENTS.md",
    bloques: [
      { titulo: "# Arrancar", lineas: ["npm install", "npm run dev"], etiqueta: "Cómo se pone en marcha" },
      { titulo: "# Antes de acabar", lineas: ["npm run lint", "npm test"], etiqueta: "Qué comprobar antes" },
      { titulo: "# Convenciones", lineas: ["Textos en español", "Una carpeta por módulo"], etiqueta: "Cómo se escribe aquí" },
      { titulo: "# No tocar", lineas: [".env", "Migraciones aplicadas"], etiqueta: "Dónde no meter mano" },
    ],
  },
  {
    tipo: "chats",
    izquierda: {
      titulo: "Cada chat nuevo",
      mensajes: [
        ...["Usamos npm, no yarn", "Los textos van en español", "Pasa los tests antes de acabar", "No toques las migraciones", "Eso ya te lo dije ayer"].map((texto) => ({ de: "yo", texto })),
        { de: "ia", texto: "Ayer. En otro chat." },
      ],
    },
    derecha: { titulo: "Con un AGENTS.md", mensajes: [{ de: "yo", texto: "Añade un filtro por fecha" }, { de: "ia", texto: "Hecho. Lint y tests en verde." }] },
    remate: "Y a otra cosa.",
  },
  {
    tipo: "editor",
    titular: "Tu IA no conoce tu proyecto. Preséntaselo.",
    archivos: ["src/", "tests/", "AGENTS.md", "README.md", "package.json"],
    abierto: "AGENTS.md",
    lineas: ["# Mi proyecto", "App para organizar mi vida.", "", "# Antes de acabar", "Pasa `npm run lint`", "y `npm test`.", "", "# No tocar", "Las migraciones aplicadas."],
  },
  {
    tipo: "mapa",
    titular: "Un archivo. Todos tus agentes.",
    centro: { texto: "AGENTS.md", detalle: "en la raíz del repo" },
    destinos: [{ texto: "Codex" }, { texto: "Cursor" }, { texto: "GitHub Copilot" }],
    aparte: { rotulo: "Estos dos necesitan un paso más", destinos: [{ texto: "Claude Code", detalle: "Impórtalo desde CLAUDE.md" }, { texto: "Gemini CLI", detalle: "Indícalo en su configuración" }] },
  },
];

const fullNode = { texto: long(18), detalle: long(30) };
const extremes = [
  { tipo: "cambio", archivo: long(28), seccion: long(34), antes: long(50), despues: long(50), nota: long(60) },
  { tipo: "esquema", titular: long(50), archivo: long(24), bloques: Array(4).fill({ titulo: long(22), lineas: [long(24), long(24)], etiqueta: long(34) }) },
  {
    tipo: "chats",
    izquierda: { titulo: long(24), mensajes: Array(6).fill({ de: "yo", texto: long(40) }) },
    derecha: { titulo: long(24), mensajes: Array(4).fill({ de: "ia", texto: long(60) }) },
    remate: long(30),
  },
  { tipo: "editor", titular: long(60), archivos: Array(6).fill(long(16)), abierto: long(16), lineas: Array(10).fill("# " + long(32)) },
  { tipo: "mapa", titular: long(50), entradas: Array(3).fill(fullNode), centro: fullNode, destinos: Array(3).fill(fullNode), aparte: { rotulo: long(40), destinos: Array(3).fill(fullNode) } },
  // Lo mínimo de cada uno: no deben quedar huecos raros.
  { tipo: "cambio", archivo: "app.ts", antes: "any", despues: "unknown" },
  { tipo: "esquema", titular: "Un prompt corto", archivo: "prompt.md", bloques: ["Qué", "Dónde", "Cuándo"].map((titulo) => ({ titulo, lineas: ["Una línea"], etiqueta: titulo })) },
  { tipo: "chats", izquierda: { titulo: "Antes", mensajes: [{ de: "yo", texto: "Arréglalo" }, { de: "ia", texto: "¿El qué?" }, { de: "yo", texto: "Lo de ayer" }] }, derecha: { titulo: "Ahora", mensajes: [{ de: "yo", texto: "Falla al guardar sin conexión" }, { de: "ia", texto: "Arreglado" }] } },
  { tipo: "editor", titular: "Menos código", archivos: ["a.ts", "b.ts", "c.ts"], abierto: "b.ts", lineas: ["// una regla", "if (!x) return;", "", "`guardar(x)`", "", "// y ya"] },
  { tipo: "mapa", titular: "Una sola puerta", entradas: [{ texto: "WhatsApp" }], centro: { texto: "API" }, destinos: [{ texto: "Agenda" }, { texto: "Avisos" }] },
];

const cases = [
  ...samples.flatMap((input) => Array.from({ length: LOOKS }, (_, look) => ({ name: `${input.tipo}-${look}`, input, look }))),
  ...extremes.map((input, i) => ({ name: `${input.tipo}-${i < DESIGNS.length ? "lleno" : "corto"}`, input, look: 0 })),
];

describe("imagen del post (spec 028)", () => {
  it.each(cases)("dibuja $name en 1080×1350", async ({ name, input, look }) => {
    const file = await drawLinkedinImage(LinkedinImageInput.parse(input), OWNER_SIGNATURE, look);
    if (process.env.VER_IMAGENES) writeFileSync(join(process.env.VER_IMAGENES, `li-${name}.jpg`), file);
    const image = await loadImage(file);
    expect([image.width, image.height]).toEqual([1080, 1350]);
  });

  it("los tipos de imagen son justo los diseños que se alternan", () => {
    expect(samples.map((s) => s.tipo)).toEqual([...DESIGNS]);
  });

  it("si las conversaciones no caben, lo dice en vez de pisar la firma", async () => {
    const mensajes = Array(6).fill({ de: "yo", texto: long(60) });
    const input = LinkedinImageInput.parse({ tipo: "chats", izquierda: { titulo: "A", mensajes }, derecha: { titulo: "B", mensajes }, remate: "Fin" });
    await expect(drawLinkedinImage(input, null)).rejects.toThrow("no caben");
  });

  it("todas las fotos del catálogo (las de Instagram) están en el repo", () => {
    for (const name of Object.keys(PHOTOS)) expect(existsSync(join("assets", "linkedin", "fotos", `${name}.jpg`)), name).toBe(true);
  });

  it("rechaza un diseño que no existe, textos largos y un archivo abierto que no está en la lista", () => {
    for (const bad of [
      { tipo: "lista", titular: "De la plantilla anterior" },
      { ...samples[0], antes: "a".repeat(51) },
      { ...samples[1], bloques: samples[1].bloques!.slice(0, 2) },
      { ...samples[2], izquierda: { titulo: "Antes", mensajes: [{ de: "yo", texto: "Hola" }] } },
      { ...samples[3], abierto: "otro.md" },
      { ...samples[4], destinos: [{ texto: "Solo uno" }] },
    ]) {
      expect(LinkedinImageInput.safeParse(bad).success, JSON.stringify(bad).slice(0, 50)).toBe(false);
    }
  });

  it("con id basta con lo que cambia; sin id hacen falta título, texto, día y hora", () => {
    const image = { imagen: samples[0], imagen_descripcion: "Un cambio de código" };
    expect(LinkedinPostInput.safeParse({ id, ...image }).success).toBe(true);
    expect(LinkedinPostInput.safeParse({ id, imagen: samples[0] }).success).toBe(false);
    expect(LinkedinPostInput.safeParse(image).error?.issues.map((i) => i.path[0])).toEqual(["titulo", "texto", "dia", "hora"]);
  });

  it("la imagen vale también como texto JSON, con la misma validación, y la herramienta enseña los diseños", () => {
    const parse = (imagen: unknown) => LinkedinPostInput.safeParse({ id, imagen_descripcion: "Algo", imagen });
    expect(parse(JSON.stringify(samples[3])).data?.imagen).toEqual(samples[3]);
    expect(parse('{"tipo":"collage"}').success).toBe(false);
    expect(parse("no es json").success).toBe(false);
    const schema = JSON.stringify(z.toJSONSchema(LinkedinPostInput, { io: "input" }).properties?.imagen);
    for (const design of DESIGNS) expect(schema).toContain(`"${design}"`);
  });
});
