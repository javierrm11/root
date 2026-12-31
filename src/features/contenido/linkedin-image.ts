import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { GlobalFonts, createCanvas, loadImage, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import { prepareSvg } from "@/features/estudios/figure-input";
import ICONS from "./linkedin-icons.json";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W, type IconName, type LinkedinImageInput, type PhotoName, type Tone } from "./linkedin-image-input";

// Plantilla de las imágenes de LinkedIn (spec 024), con los colores y las letras de javierm.dev. Un titular grande, un
// solo elemento visual y la firma abajo. Aquí sí van colores sueltos: es un PNG, no la interfaz.

const ASSETS = join(process.cwd(), "assets", "linkedin");
const MARGIN = 80;
const INNER = W - 2 * MARGIN;
/** Donde acaba el contenido y empieza la firma. */
const BOTTOM = 1170;

export const NIGHT = "#06142a";
export const WHITE = "#ffffff";
const SMOKE = "#b9c8de";
const RED = "#ff7a7a";
export const TONE: Record<Tone, string> = { celeste: "#4fc3ff", ambar: "#ffc857", rojo: RED, verde: "#4fdc94" };
const TONE_ICON: Record<Tone, IconName> = { celeste: "circle-check", ambar: "circle-question-mark", rojo: "circle-x", verde: "circle-check" };

// Poppins no tiene letras griegas ni casi símbolos: los pone Manrope.
const FONT = {
  title: "800 $px LiTitle, LiSymbols",
  strong: "600 $px LiStrong, LiSymbols",
  medium: "500 $px LiMedium, LiSymbols",
  text: "400 $px LiText, LiSymbols",
};
type Font = keyof typeof FONT;

/** Quién firma. Sin firma (otra cuenta que no es la del dueño), el pie queda vacío. */
export type Signature = { name: string; web: string } | null;
export const OWNER_SIGNATURE: Signature = { name: "Javier Ruiz Molero", web: "javierm.dev" };

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  const files = { LiTitle: "Poppins-ExtraBold", LiStrong: "Poppins-SemiBold", LiMedium: "Poppins-Medium", LiText: "Karla", LiSymbols: "Manrope" };
  for (const [family, file] of Object.entries(files)) {
    if (!GlobalFonts.registerFromPath(join(ASSETS, "fuentes", `${file}.ttf`), family)) throw new Error("No se pudo cargar la letra de las imágenes");
  }
  fontsReady = true;
}

export type Ctx = SKRSContext2D;
export const setFont = (x: Ctx, font: Font, size: number) => {
  x.font = FONT[font].replace("$", String(size));
};

/** Una cifra no se separa de su unidad al cambiar de línea («5 ms», «95 %»). */
const glueUnits = (text: string) => text.replace(/(\d) (?=(?:ms|s|V|A|h|m|%|€|g\.l\.)(?:[\s.,;:)]|$))/g, "$1\u00a0");

function wrap(x: Ctx, text: string, max: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of glueUnits(text).split(/[ \n\t]+/)) {
    const next = current ? `${current} ${word}` : word;
    if (current && x.measureText(next).width > max) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  return [...lines, current];
}

export type Block = { font: Font; size: number; lines: string[]; leading: number; height: number };

/** El mayor tamaño con el que el texto cabe en ese ancho y ese número de líneas. */
export function fit(x: Ctx, text: string, font: Font, size: number, max: number, maxLines: number, leading = 1.14): Block {
  let lines: string[] = [];
  for (; size >= 20; size -= 2) {
    setFont(x, font, size);
    lines = wrap(x, text, max);
    if (lines.length <= maxLines && lines.every((l) => x.measureText(l).width <= max)) break;
  }
  // Líneas equilibradas: se estrecha mientras no haga falta una más, para no dejar una palabra suelta al final.
  for (let width = max - 20; lines.length > 1 && width > max * 0.55; width -= 20) {
    const tighter = wrap(x, text, width);
    if (tighter.length > lines.length || tighter.some((l) => x.measureText(l).width > width)) break;
    lines = tighter;
  }
  return { font, size, lines, leading, height: lines.length * size * leading };
}

/** Pinta el bloque con su borde superior en `top` y devuelve dónde acaba. */
export function paint(x: Ctx, block: Block, color: string, left: number, top: number) {
  setFont(x, block.font, block.size);
  x.fillStyle = color;
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  const step = block.size * block.leading;
  block.lines.forEach((l, i) => x.fillText(l, left, top + i * step + step / 2 + block.size * 0.35));
  return top + block.height;
}

export function label(x: Ctx, text: string, font: Font, size: number, color: string, px: number, baseline: number, align: "left" | "right" | "center" = "left") {
  setFont(x, font, size);
  x.fillStyle = color;
  x.textAlign = align;
  x.textBaseline = "alphabetic";
  x.fillText(text, px, baseline);
}

export async function drawIcon(x: Ctx, name: IconName, left: number, top: number, size: number, color: string, stroke = 2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  x.drawImage(await loadImage(Buffer.from(svg)), left, top);
}

function background(x: Ctx) {
  x.fillStyle = NIGHT;
  x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W, 0, 0, W, 0, 1150);
  glow.addColorStop(0, "rgba(0,102,204,0.5)");
  glow.addColorStop(1, "rgba(0,102,204,0)");
  x.fillStyle = glow;
  x.fillRect(0, 0, W, H);
}

export const loadPhoto = async (name: PhotoName) => loadImage(await readFile(join(ASSETS, "fotos", `${name}.jpg`)));

/** Foto a todo el ancho que se funde con el azul noche. `fade`: [posición, opacidad del azul]. */
async function drawPhoto(x: Ctx, name: PhotoName, height: number, fade: Array<[number, number]>) {
  x.fillStyle = NIGHT;
  x.fillRect(0, 0, W, H);
  const image = await loadPhoto(name);
  const scale = Math.max(W / image.width, height / image.height);
  const [width, tall] = [image.width * scale, image.height * scale];
  x.save();
  x.beginPath();
  x.rect(0, 0, W, height);
  x.clip();
  x.drawImage(image, (W - width) / 2, (height - tall) / 2, width, tall);
  const veil = x.createLinearGradient(0, 0, 0, height);
  for (const [at, alpha] of fade) veil.addColorStop(at, `rgba(6,20,42,${alpha})`);
  x.fillStyle = veil;
  x.fillRect(0, 0, W, height);
  x.restore();
}

/** Titular y frase de apoyo arriba; devuelve dónde acaban. */
function heading(x: Ctx, titular: string | undefined, apoyo: string | undefined, top = 92) {
  let y = top;
  if (titular) y = paint(x, fit(x, titular, "title", 88, INNER, 3), WHITE, MARGIN, y);
  if (apoyo) y = paint(x, fit(x, apoyo, "text", 38, INNER, 3, 1.36), SMOKE, MARGIN, y + 22);
  return y;
}

/** Margen superior para centrar algo de alto `height` en el hueco que queda hasta la firma. */
const centered = (from: number, height: number) => from + Math.max(40, (BOTTOM - from - height) / 2);

type Of<T extends LinkedinImageInput["tipo"]> = Extract<LinkedinImageInput, { tipo: T }>;

async function photoLayout(x: Ctx, d: Of<"foto">) {
  await drawPhoto(x, d.foto, H, [[0, 0.05], [0.36, 0.2], [0.64, 0.9], [1, 1]]);
  const title = fit(x, d.titular, "title", 100, INNER, 4, 1.12);
  const support = d.apoyo ? fit(x, d.apoyo, "text", 40, INNER, 3, 1.36) : null;
  const top = BOTTOM - 10 - title.height - (support ? support.height + 26 : 0);
  const end = paint(x, title, WHITE, MARGIN, top);
  if (support) paint(x, support, SMOKE, MARGIN, end + 26);
}

async function listLayout(x: Ctx, d: Of<"lista">) {
  let y: number;
  if (d.foto) {
    await drawPhoto(x, d.foto, 640, [[0, 0.1], [0.5, 0.4], [1, 1]]);
    const title = fit(x, d.titular, "title", 80, INNER, 3);
    y = paint(x, title, WHITE, MARGIN, 610 - title.height) + 30;
  } else {
    background(x);
    y = heading(x, d.titular, undefined) + 30;
  }
  const step = Math.min(d.filas.some((r) => r.detalle) ? 178 : 138, (BOTTOM - y) / d.filas.length);
  const box = Math.min(92, step - 26);
  const top = y + (BOTTOM - y - step * d.filas.length) / 2;
  for (const [i, row] of d.filas.entries()) {
    const middle = top + i * step + step / 2;
    const color = TONE[row.tono ?? "celeste"];
    x.save();
    x.globalAlpha = 0.16;
    x.fillStyle = color;
    x.beginPath();
    x.roundRect(MARGIN, middle - box / 2, box, box, 24);
    x.fill();
    x.restore();
    await drawIcon(x, row.icono, MARGIN + box * 0.22, middle - box * 0.28, Math.round(box * 0.56), color);
    let room = INNER - box - 32;
    if (row.valor) {
      const value = fit(x, row.valor, "title", 54, 260, 1);
      label(x, row.valor, "title", value.size, color, W - MARGIN, middle + value.size * 0.35, "right");
      room -= x.measureText(row.valor).width + 28;
    }
    const text = fit(x, row.texto, "medium", 40, room, row.detalle ? 1 : 2, 1.2);
    const detail = row.detalle ? fit(x, row.detalle, "text", 32, room, 2, 1.25) : null;
    const start = middle - (text.height + (detail ? detail.height + 2 : 0)) / 2;
    const end = paint(x, text, WHITE, MARGIN + box + 32, start);
    if (detail) paint(x, detail, SMOKE, MARGIN + box + 32, end + 2);
  }
}

async function compareLayout(x: Ctx, d: Of<"comparacion">) {
  background(x);
  const from = heading(x, d.titular, d.apoyo);
  // Las dos cifras al mismo tamaño: se comparan de un vistazo.
  const notes = d.lados.map((s) => (s.nota ? fit(x, s.nota, "text", 34, INNER - 60, 2, 1.3) : null));
  const fixed = notes.reduce((total, n) => total + 52 + (n ? n.height + 6 : 0), 0);
  // Con un titular largo, primero encoge la separación y después las cifras: nunca se pisa la firma.
  const room = BOTTOM - from - 40 - fixed;
  const widest = Math.min(...d.lados.map((s) => fit(x, s.cifra, "title", 172, INNER, 1).size));
  const size = Math.min(widest, (room - 60) / 2.16);
  const gap = Math.min(56, (room - size * 2.16) / 2);
  const heights = notes.map((n) => 52 + size * 1.08 + (n ? n.height + 6 : 0));
  let y = centered(from, heights[0] + heights[1] + gap * 2);
  for (const [i, side] of d.lados.entries()) {
    const color = TONE[side.tono];
    paint(x, fit(x, side.etiqueta, "medium", 38, INNER, 1), WHITE, MARGIN, y);
    const end = paint(x, { font: "title", size, lines: [side.cifra], leading: 1.08, height: size * 1.08 }, color, MARGIN - size * 0.03, y + 48);
    const note = notes[i];
    if (note) {
      await drawIcon(x, side.icono ?? TONE_ICON[side.tono], MARGIN, end + 10, 42, color, 2.2);
      paint(x, note, SMOKE, MARGIN + 60, end + 8);
    }
    y += heights[i] + gap;
    if (i === 0) {
      x.fillStyle = "rgba(185,200,222,0.22)";
      x.fillRect(MARGIN, y - 2, INNER, 2);
      y += gap;
    }
  }
}

function barsLayout(x: Ctx, d: Of<"barras">) {
  background(x);
  const from = heading(x, d.titular, d.apoyo);
  const max = Math.max(...d.barras.map((b) => b.valor));
  const step = Math.min(250, (BOTTOM - from - 40) / d.barras.length);
  const thick = Math.min(92, step - 100);
  const widest = Math.max(...d.barras.map((b) => {
    setFont(x, "title", 64);
    return x.measureText(b.texto).width;
  }));
  let y = centered(from, step * d.barras.length);
  for (const bar of d.barras) {
    paint(x, fit(x, bar.etiqueta, "medium", 38, INNER, 1), WHITE, MARGIN, y);
    const width = Math.max(14, (bar.valor / max) * (INNER - widest - 32));
    x.fillStyle = TONE[bar.tono];
    x.beginPath();
    x.roundRect(MARGIN, y + 60, width, thick, Math.min(16, width / 2));
    x.fill();
    label(x, bar.texto, "title", 64, TONE[bar.tono], MARGIN + width + 28, y + 60 + thick / 2 + 23);
    y += step;
  }
}

const number = (value: number) => value.toLocaleString("es-ES", { maximumFractionDigits: 3, useGrouping: false }).replace("-", "−");

async function intervalsLayout(x: Ctx, d: Of<"intervalos">) {
  background(x);
  const from = heading(x, d.titular, d.apoyo);
  const known = d.filas.flatMap((r) => [r.desde, r.referencia, ...(r.hasta === undefined ? [] : [r.hasta]), ...(r.media === undefined ? [] : [r.media])]);
  const low = Math.min(...known);
  const span = Math.max(...known) - low || 1;
  // Con un intervalo infinito se deja sitio a la derecha para la flecha.
  const high = d.filas.some((r) => r.hasta === undefined) ? low + span * 2.6 : low + span;
  const px = (value: number) => MARGIN + 60 + ((value - low) / (high - low)) * (INNER - 120);
  const step = Math.min(340, (BOTTOM - from - 20) / d.filas.length);
  let y = centered(from, step * d.filas.length - 20);
  for (const row of d.filas) {
    const color = TONE[row.tono];
    const bar = y + 112;
    paint(x, fit(x, row.nombre, "strong", 40, INNER, 1), WHITE, MARGIN, y);
    const [start, end, zero] = [px(row.desde), row.hasta === undefined ? W - MARGIN - 20 : px(row.hasta), px(row.referencia)];
    x.strokeStyle = color;
    x.lineWidth = 20;
    x.lineCap = "round";
    x.beginPath();
    x.moveTo(start, bar);
    x.lineTo(end, bar);
    x.stroke();
    if (row.hasta === undefined) {
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(end - 6, bar - 30);
      x.lineTo(end + 34, bar);
      x.lineTo(end - 6, bar + 30);
      x.fill();
    }
    x.strokeStyle = RED;
    x.lineWidth = 5;
    x.lineCap = "butt";
    x.setLineDash([10, 8]);
    x.beginPath();
    x.moveTo(zero, bar - 46);
    x.lineTo(zero, bar + 10);
    x.stroke();
    x.setLineDash([]);
    if (row.media !== undefined) {
      x.fillStyle = WHITE;
      x.beginPath();
      x.arc(px(row.media), bar, 18, 0, Math.PI * 2);
      x.fill();
    }
    // La referencia va arriba de su línea y los extremos debajo de la barra: así no se pisan aunque estén pegados.
    label(x, number(row.referencia), "strong", 34, RED, zero + 14, bar - 24);
    label(x, number(row.desde), "strong", 42, color, start, bar + 78, "center");
    label(x, row.hasta === undefined ? "∞" : number(row.hasta), "strong", 42, color, end, bar + 78, "center");
    if (row.veredicto) {
      await drawIcon(x, TONE_ICON[row.tono], MARGIN, bar + 108, 46, color, 2.2);
      label(x, row.veredicto, "strong", 36, color, MARGIN + 62, bar + 144);
    }
    y += step;
  }
}

async function proportionLayout(x: Ctx, d: Of<"proporcion">) {
  background(x);
  const from = heading(x, d.titular, d.apoyo);
  const columns = d.total <= 5 ? d.total : d.total <= 10 ? Math.ceil(d.total / 2) : 5;
  const rows = Math.ceil(d.total / columns);
  const cell = Math.min(INNER / columns, (BOTTOM - from - 200) / rows, 230);
  const legend = 130;
  const top = centered(from, cell * rows + legend);
  const size = Math.round(cell * 0.66);
  for (let i = 0; i < d.total; i++) {
    const marked = i < d.marcados;
    const left = MARGIN + (i % columns) * cell;
    await drawIcon(x, d.icono, left, top + Math.floor(i / columns) * cell, size, marked ? TONE[d.tono] : "#4a5f82", marked ? 2.4 : 1.6);
  }
  const base = top + cell * rows + 24;
  const legendRow = (count: number, text: string, color: string, baseline: number) => {
    label(x, String(count), "title", 48, color, MARGIN, baseline);
    const width = x.measureText(String(count)).width;
    label(x, text, "medium", 36, WHITE, MARGIN + width + 18, baseline);
  };
  legendRow(d.marcados, d.leyenda, TONE[d.tono], base + 40);
  legendRow(d.total - d.marcados, d.resto, "#8fa3c2", base + 104);
}

async function figureLayout(x: Ctx, d: Of<"cifra">) {
  if (d.foto) await drawPhoto(x, d.foto, H, [[0, 0.35], [0.4, 0.55], [0.7, 0.92], [1, 1]]);
  else background(x);
  const figure = fit(x, d.cifra, "title", 300, INNER, 1, 1.05);
  const title = fit(x, d.titular, "title", 66, INNER, 4, 1.16);
  const support = d.apoyo ? fit(x, d.apoyo, "text", 40, INNER, 4, 1.36) : null;
  const height = figure.height + 20 + title.height + (support ? 26 + support.height : 0);
  let y = d.foto ? BOTTOM - 10 - height : centered(60, height);
  y = paint(x, figure, TONE[d.tono ?? "celeste"], MARGIN - figure.size * 0.03, y) + 20;
  y = paint(x, title, WHITE, MARGIN, y);
  if (support) paint(x, support, SMOKE, MARGIN, y + 26);
}

/** Un dibujo de Claude (SVG con fondo transparente) dentro de la plantilla. */
async function drawingLayout(x: Ctx, d: Of<"dibujo">, svg: string) {
  background(x);
  const from = heading(x, d.titular, d.apoyo) + 40;
  const image = await loadImage(Buffer.from(prepareSvg(svg, "LiMedium, LiSymbols"))).catch(() => {
    throw new Error("No se pudo dibujar el SVG: revisa que esté bien formado");
  });
  const room = BOTTOM - from;
  const scale = Math.min(INNER / image.width, room / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  x.drawImage(image, (W - width) / 2, from + (room - height) / 2, width, height);
}

function sign(x: Ctx, signature: Signature) {
  if (!signature) return;
  x.fillStyle = TONE.celeste;
  x.fillRect(MARGIN, H - 130, 56, 6);
  label(x, signature.name, "text", 30, SMOKE, MARGIN, H - 66);
  label(x, signature.web, "strong", 36, WHITE, W - MARGIN, H - 66, "right");
}

/** Un lienzo vacío con las letras cargadas. */
export function newCanvas() {
  registerFonts();
  const canvas = createCanvas(W, H);
  return { canvas, x: canvas.getContext("2d") };
}

/** En JPEG: con fotos, un PNG pesaría diez veces más (e Instagram no admite otra cosa). */
export const toJpeg = (canvas: Canvas) => canvas.toBuffer("image/jpeg", 93);

/** Pinta el contenido según el tipo, sin la firma. */
async function paintLayout(x: Ctx, input: LinkedinImageInput, svg?: string) {
  switch (input.tipo) {
    case "foto":
      return photoLayout(x, input);
    case "lista":
      return listLayout(x, input);
    case "comparacion":
      return compareLayout(x, input);
    case "barras":
      return barsLayout(x, input);
    case "intervalos":
      return intervalsLayout(x, input);
    case "proporcion":
      return proportionLayout(x, input);
    case "cifra":
      return figureLayout(x, input);
    case "dibujo":
      if (!svg) throw new Error("Falta el dibujo (imagen_svg)");
      return drawingLayout(x, input, svg);
  }
}

/** Dibuja la imagen del post de LinkedIn. */
export async function drawLinkedinImage(input: LinkedinImageInput, signature: Signature, svg?: string): Promise<Buffer> {
  const { canvas, x } = newCanvas();
  await paintLayout(x, input, svg);
  sign(x, signature);
  return toJpeg(canvas);
}
