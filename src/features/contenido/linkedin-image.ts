import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { GlobalFonts, createCanvas, loadImage, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import ICONS from "./linkedin-icons.json";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W, type IconName, type LinkedinImageInput, type PhotoName, type Tone } from "./linkedin-image-input";

// Las imágenes de LinkedIn (spec 028): cinco diseños que se alternan, cada uno con tres juegos de colores (`look`).
// Las ayudas de dibujo las comparte Instagram. Aquí sí van colores sueltos: es una imagen, no la interfaz.

const ASSETS = join(process.cwd(), "assets", "linkedin");
const MARGIN = 72;
const INNER = W - 2 * MARGIN;
/** Donde acaba el contenido y empieza la firma. */
const BOTTOM = 1196;

export const NIGHT = "#06142a";
export const WHITE = "#ffffff";
export const TONE: Record<Tone, string> = { celeste: "#4fc3ff", ambar: "#ffc857", rojo: "#ff7a7a", verde: "#4fdc94" };

// Poppins no tiene letras griegas ni casi símbolos: los pone Manrope.
const FONT = {
  title: "800 $px LiTitle, LiSymbols",
  strong: "600 $px LiStrong, LiSymbols",
  medium: "500 $px LiMedium, LiSymbols",
  text: "400 $px LiText, LiSymbols",
  code: "800 $px LiCode, LiSymbols",
  mono: "500 $px LiMono, LiSymbols",
  // Solo Instagram (spec 029): la de revista y las dos de cartel.
  serif: "400 $px LiSerif, LiSymbols",
  poster: "800 $px LiPoster, LiSymbols",
  posterText: "600 $px LiPosterText, LiSymbols",
};
type Font = keyof typeof FONT;

/** Quién firma. Sin firma (otra cuenta que no es la del dueño), el pie queda vacío. */
export type Signature = { name: string; web: string } | null;
export const OWNER_SIGNATURE: Signature = { name: "Javier Ruiz Molero", web: "javierm.dev" };

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  const files = { LiTitle: "Poppins-ExtraBold", LiStrong: "Poppins-SemiBold", LiMedium: "Poppins-Medium", LiText: "Karla", LiCode: "JetBrainsMono-ExtraBold", LiMono: "JetBrainsMono-Medium", LiSymbols: "Manrope", LiSerif: "DMSerifDisplay-Regular", LiPoster: "BarlowCondensed-ExtraBold", LiPosterText: "BarlowCondensed-SemiBold" };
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

export type Block = { font: Font; size: number; lines: string[]; leading: number; height: number; track?: number };

/** El mayor tamaño con el que el texto cabe en ese ancho y ese número de líneas. `track`: espacio entre letras, en em. */
export function fit(x: Ctx, text: string, font: Font, size: number, max: number, maxLines: number, leading = 1.14, track?: number): Block {
  let lines: string[] = [];
  for (; size >= 20; size -= 2) {
    setFont(x, font, size);
    if (track) x.letterSpacing = `${track * size}px`;
    lines = wrap(x, text, max);
    if (lines.length <= maxLines && lines.every((l) => x.measureText(l).width <= max)) break;
  }
  // Líneas equilibradas: se estrecha mientras no haga falta una más, para no dejar una palabra suelta al final.
  for (let width = max - 20; lines.length > 1 && width > max * 0.55; width -= 20) {
    const tighter = wrap(x, text, width);
    if (tighter.length > lines.length || tighter.some((l) => x.measureText(l).width > width)) break;
    lines = tighter;
  }
  if (track) x.letterSpacing = "0px";
  return { font, size, lines, leading, height: lines.length * size * leading, track };
}

/** Pinta el bloque con su borde superior en `top` y devuelve dónde acaba. */
export function paint(x: Ctx, block: Block, color: string, left: number, top: number) {
  setFont(x, block.font, block.size);
  if (block.track) x.letterSpacing = `${block.track * block.size}px`;
  x.fillStyle = color;
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  const step = block.size * block.leading;
  block.lines.forEach((l, i) => x.fillText(l, left, top + i * step + step / 2 + block.size * 0.35));
  if (block.track) x.letterSpacing = "0px";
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

export const loadPhoto = async (name: PhotoName) => loadImage(await readFile(join(ASSETS, "fotos", `${name}.jpg`)));

type Of<T extends LinkedinImageInput["tipo"]> = Extract<LinkedinImageInput, { tipo: T }>;
/** Color de la firma: a la izquierda el nombre y a la derecha la web. */
type Ink = [name: string, web: string];

function fill(x: Ctx, color: string, left = 0, top = 0, width = W, height = H, radius: number | number[] = 0) {
  x.fillStyle = color;
  x.beginPath();
  x.roundRect(left, top, width, height, radius);
  x.fill();
}

/** Caja con borde grueso: el relleno por dentro, para que la esquina no asome. */
function framed(x: Ctx, color: string, border: string, left: number, top: number, width: number, height: number, radius: number) {
  fill(x, border, left, top, width, height, radius);
  fill(x, color, left + 4, top + 4, width - 8, height - 8, radius - 4);
}

const headline = (x: Ctx, text: string, size: number, maxLines: number, width = INNER) => fit(x, text, "title", size, width, maxLines, 1.05, -0.025);

/** El mayor tamaño que sirve para todos los textos a la vez; null si ni el menor cabe. */
function together<T>(from: number, to: number, make: (size: number) => T, fits: (made: T, size: number) => boolean): T | null {
  for (let size = from; size >= to; size -= 2) {
    const made = make(size);
    if (fits(made, size)) return made;
  }
  return null;
}

/** Bloques centrados en una caja, uno debajo de otro. */
function centerText(x: Ctx, blocks: Block[], color: string, middle: number, top: number, height: number) {
  let y = top + (height - blocks.reduce((total, b) => total + b.height, 0)) / 2;
  for (const block of blocks) {
    for (const text of block.lines) {
      setFont(x, block.font, block.size);
      y = paint(x, { ...block, lines: [text], height: block.size * block.leading }, color, middle - x.measureText(text).width / 2, y);
    }
  }
}

const CHANGE_LOOKS = [
  { bg: "#0d1117", ink: "#e6edf3", dim: "#9da7b3", rule: "#2b323b", out: ["#4b1419", "#ffc9c5", "#ff7b72"], in: ["#0f3d20", "#b9f6c5", "#56d364"] },
  { bg: "#ffffff", ink: "#1f2328", dim: "#59636e", rule: "#d1d9e0", out: ["#ffd1cc", "#7d1a14", "#cf222e"], in: ["#aff0bd", "#0b4a20", "#1a7f37"] },
  { bg: "#1d1836", ink: "#efeaff", dim: "#a99fd0", rule: "#3a3260", out: ["#61203f", "#ffc4d8", "#ff7fa8"], in: ["#135250", "#aef5e4", "#4fe0c0"] },
];

/** Un cambio de código gigante: la línea que se quita y la que se pone, en dos franjas. */
function changeLayout(x: Ctx, d: Of<"cambio">, look: number): Ink {
  const c = CHANGE_LOOKS[look];
  fill(x, c.bg);
  label(x, d.archivo, "mono", 32, c.dim, MARGIN, 76);
  label(x, "−1", "code", 32, c.out[2], W - MARGIN, 76, "right");
  label(x, "+1", "code", 32, c.in[2], W - MARGIN - 64, 76, "right");
  fill(x, c.rule, 0, 124, W, 3);
  if (d.seccion) label(x, `@@ ${d.seccion} @@`, "mono", 32, c.dim, MARGIN, 196);
  const top = d.seccion ? 246 : 172;
  const note = d.nota ? fit(x, d.nota, "medium", 42, INNER - 24, 2, 1.25) : null;
  const bottom = note ? BOTTOM - note.height - 44 : BOTTOM;
  const [gap, room] = [14, bottom - top];
  const rows = together(
    140,
    48,
    (size) => [d.antes, d.despues].map((text) => fit(x, text, "code", size, W - 96 - 48, 9, 1.1, -0.055)),
    (made, size) => made.every((b) => b.size === size) && made[0].height + made[1].height + gap + 120 <= room,
  );
  if (!rows) throw new Error("El cambio no cabe: acorta «antes» o «despues»");
  // Lo que sobra se reparte entre las dos franjas, sin que queden enormes con dos frases cortas.
  const pad = Math.min(170, (room - gap - rows[0].height - rows[1].height) / 4);
  let y = top;
  for (const [i, row] of rows.entries()) {
    const [band, ink, mark] = i === 0 ? c.out : c.in;
    const height = row.height + pad * 2;
    fill(x, band, 0, y, W, height);
    label(x, i === 0 ? "−" : "+", "code", row.size, mark, 50, y + pad + row.size * 0.9, "center");
    paint(x, row, ink, 96, y + pad);
    y += height + gap;
  }
  if (note) paint(x, note, c.ink, 96, y + 26);
  return [c.ink, c.ink];
}

const PARTS_LOOKS = [
  { bg: WHITE, ink: NIGHT, line: NIGHT, parts: ["#cde6ff", "#c6f3d3", "#ffe79a", "#ffcfc7"] },
  { bg: "#ffd84d", ink: NIGHT, line: NIGHT, parts: [WHITE, "#ffe9e0", "#dff3ff", "#e2f8e6"] },
  { bg: "#0b3d3a", ink: "#effff8", line: "#effff8", parts: ["#b8f2d9", "#ffe08a", "#ffc2b0", "#cfe3ff"] },
];

/** Un archivo por dentro: cada trozo de un color, con una línea hasta su explicación. */
function partsLayout(x: Ctx, d: Of<"esquema">, look: number): Ink {
  const c = PARTS_LOOKS[look];
  fill(x, c.bg);
  const top = paint(x, headline(x, d.titular, 92, 2), c.ink, MARGIN, 66) + 52;
  const [width, bar, height] = [572, 72, BOTTOM - top];
  framed(x, c.parts[0], NIGHT, MARGIN, top, width, height, 24);
  x.save();
  x.beginPath();
  x.roundRect(MARGIN + 4, top + 4, width - 8, height - 8, 20);
  x.clip();
  fill(x, NIGHT, MARGIN, top, width, bar);
  paint(x, fit(x, d.archivo, "code", 30, width - 60, 1, 1.4), WHITE, MARGIN + 30, top + (bar - 42) / 2 + 2);
  const step = (height - bar) / d.bloques.length;
  const inside = width - 60;
  const text = together(
    38,
    24,
    (size) => d.bloques.map((b) => [fit(x, b.titulo, "code", size, inside, 1, 1.46), ...b.lineas.map((l) => fit(x, l, "mono", size, inside, 1, 1.46))]),
    (made, size) => made.flat().every((b) => b.size === size),
  )!;
  for (const [i, rows] of text.entries()) {
    const from = top + bar + i * step;
    fill(x, c.parts[i], MARGIN, from, width, step + 1);
    let y = from + (step - rows.reduce((total, b) => total + b.height, 0)) / 2;
    for (const row of rows) y = paint(x, row, NIGHT, MARGIN + 30, y);
  }
  x.restore();
  for (const [i, part] of d.bloques.entries()) {
    const middle = top + bar + i * step + step / 2;
    x.fillStyle = c.line;
    x.fillRect(MARGIN + width, middle - 2, 74, 4);
    x.beginPath();
    x.arc(MARGIN + width - 4, middle, 10, 0, Math.PI * 2);
    x.fillStyle = NIGHT;
    x.fill();
    const text = fit(x, part.etiqueta, "strong", 38, W - 738 - 44, 4, 1.18);
    paint(x, text, c.ink, 738, middle - text.height / 2);
  }
  return [c.ink, c.ink];
}

type Bubble = [background: string, ink: string];
const CHAT_LOOKS: Array<{ sides: Array<{ bg: string; ink: string; yo: Bubble; ia: Bubble }>; accent: string }> = [
  {
    sides: [
      { bg: "#ffd9cf", ink: NIGHT, yo: [WHITE, NIGHT], ia: ["#c8321f", WHITE] },
      { bg: NIGHT, ink: WHITE, yo: ["#4fc3ff", NIGHT], ia: ["#1a3255", WHITE] },
    ],
    accent: "#4fc3ff",
  },
  {
    sides: [
      { bg: "#dfe3ea", ink: "#1c2230", yo: [WHITE, "#1c2230"], ia: ["#4b5467", WHITE] },
      { bg: "#5b3df5", ink: WHITE, yo: ["#ffe066", "#1c1250"], ia: ["#7a61ff", WHITE] },
    ],
    accent: "#ffe066",
  },
  {
    sides: [
      { bg: "#ffe08a", ink: "#2b1d00", yo: [WHITE, "#2b1d00"], ia: ["#8a3b12", WHITE] },
      { bg: "#0b3d2e", ink: WHITE, yo: ["#7cf0b2", "#06281d"], ia: ["#1a5a46", WHITE] },
    ],
    accent: "#7cf0b2",
  },
];

/** Dos conversaciones con la IA, una en cada mitad: lo que escribes a la derecha y lo que contesta a la izquierda. */
function chatsLayout(x: Ctx, d: Of<"chats">, look: number): Ink {
  const c = CHAT_LOOKS[look];
  const [half, gap, padX, padY] = [W / 2, 20, 28, 22];
  const chats = [d.izquierda, d.derecha];
  c.sides.forEach((side, i) => fill(x, side.bg, i * half, 0, half, H));
  const titles = together(66, 40, (size) => chats.map((chat) => headline(x, chat.titulo, size, 2, half - 100)), (made, size) => made.every((b) => b.size === size))!;
  titles.forEach((title, i) => paint(x, title, c.sides[i].ink, i * half + 56, 70));
  const top = 70 + Math.max(...titles.map((t) => t.height)) + 62;
  const closing = d.remate ? headline(x, d.remate, 56, 2, half - 100) : null;
  const end = (i: number) => (i === 1 && closing ? BOTTOM - closing.height - 40 : BOTTOM);
  const talk = together(
    50,
    26,
    (size) => chats.map((chat) => chat.mensajes.map((m) => fit(x, m.texto, "medium", size, 430 - 2 * padX, 5, 1.28))),
    (made, size) => made.every((list, i) => list.every((b) => b.size === size) && top + list.reduce((total, b) => total + b.height + 2 * padY + gap, -gap) <= end(i)),
  );
  if (!talk) throw new Error("Las conversaciones no caben: quita algún mensaje o acórtalos");
  for (const [i, list] of talk.entries()) {
    let y = top;
    for (const [j, text] of list.entries()) {
      const mine = chats[i].mensajes[j].de === "yo";
      const [background, ink] = c.sides[i][mine ? "yo" : "ia"];
      setFont(x, text.font, text.size);
      const width = Math.max(...text.lines.map((l) => x.measureText(l).width)) + 2 * padX;
      const height = text.height + 2 * padY;
      const left = mine ? (i + 1) * half - 40 - width : i * half + 40;
      fill(x, background, left, y, width, height, mine ? [34, 34, 8, 34] : [34, 34, 34, 8]);
      paint(x, text, ink, left + padX, y + padY);
      y += height + gap;
    }
  }
  if (closing) paint(x, closing, c.accent, half + 56, BOTTOM - closing.height);
  return [c.sides[0].ink, c.sides[1].ink];
}

const EDITOR_LOOKS = [
  { bg: "#4fc3ff", ink: NIGHT, title: "#4fc3ff", mark: "#ffc857" },
  { bg: "#ffc857", ink: "#2b1d00", title: "#ffc857", mark: "#7cf0b2" },
  { bg: "#6d4aff", ink: WHITE, title: "#b9a8ff", mark: "#7cf0b2" },
];

/** Un titular enorme y un archivo abierto en el editor, que se sale por la derecha. */
function editorLayout(x: Ctx, d: Of<"editor">, look: number): Ink {
  const c = EDITOR_LOOKS[look];
  fill(x, c.bg);
  const top = paint(x, headline(x, d.titular, 104, 4, INNER + 20), c.ink, MARGIN, 70) + 50;
  const [bar, tree, end] = [78, 300, BOTTOM + 4];
  x.save();
  x.beginPath();
  x.rect(0, 0, W, end);
  x.clip();
  x.save();
  x.shadowColor = "rgba(4,16,38,0.45)";
  x.shadowBlur = 90;
  x.shadowOffsetY = 30;
  fill(x, "#0d1626", MARGIN, top, W, H, 30);
  x.restore();
  ["#ff6159", "#ffbd2e", "#28c941"].forEach((color, i) => fill(x, color, MARGIN + 30 + i * 34, top + 29, 20, 20, 10));
  fill(x, "#22304a", MARGIN, top + bar, W, 2);
  fill(x, "#22304a", MARGIN + tree, top + bar, 2, H);
  const names = together(30, 20, (size) => d.archivos.map((name) => fit(x, name, name === d.abierto ? "code" : "mono", size, tree - 56, 1, 1)), (made, size) => made.every((b) => b.size === size))!;
  names.forEach((name, i) => {
    const y = top + bar + 28 + i * 60;
    const open = d.archivos[i] === d.abierto;
    if (open) fill(x, c.title, MARGIN, y, tree, 60);
    paint(x, name, open ? NIGHT : "#8fa2c0", MARGIN + 30, y + (60 - name.height) / 2);
  });
  x.restore();

  const left = MARGIN + tree + 36;
  const plain = d.lineas.map((text) => text.replaceAll("`", ""));
  const room = end - top - bar - 56;
  const size = together(46, 22, (px) => px, (px) => {
    setFont(x, "code", px);
    return plain.every((text) => x.measureText(text).width <= W - left - 30) && plain.length * px * 1.64 <= room;
  })!;
  const step = Math.min(size * 2, room / plain.length);
  d.lineas.forEach((text, i) => {
    const baseline = top + bar + 28 + i * step + step / 2 + size * 0.35;
    const heading = /^(#|\/\/)/.test(text);
    let px = left;
    text.split("`").forEach((piece, j) => {
      const marked = j % 2 === 1;
      label(x, piece, heading ? "code" : "mono", size, heading ? c.title : marked ? c.mark : "#d7e3f5", px, baseline);
      px += x.measureText(piece).width;
    });
  });
  return [c.ink, c.ink];
}

const MAP_LOOKS = [
  { bg: "#f3f0ff", ink: NIGHT, center: ["#6d4aff", WHITE], from: WHITE, to: "#c6f3d3", apart: "#ffe79a" },
  { bg: "#ffe3d8", ink: "#2a0f0a", center: ["#d63a1e", WHITE], from: WHITE, to: "#ffd166", apart: "#cfe6ff" },
  { bg: NIGHT, ink: WHITE, center: ["#4fc3ff", NIGHT], from: "#dbe6f7", to: "#a9f0c6", apart: "#ffd98a" },
];
type Node = Of<"mapa">["centro"];

/** Una pieza en el centro, lo que le llega por arriba y a dónde va por abajo. */
function mapLayout(x: Ctx, d: Of<"mapa">, look: number): Ink {
  const c = MAP_LOOKS[look];
  fill(x, c.bg);
  const from = paint(x, headline(x, d.titular, 92, 2), c.ink, MARGIN, 66) + 50;
  const room = BOTTOM - from;
  // Altos de cada pieza; se estiran o se encogen juntos para ocupar el hueco.
  const sizes = { inputs: d.entradas ? 140 : 0, wireIn: d.entradas ? 100 : 0, center: 200, wire: 150, targets: 180, caption: d.aparte ? 96 : 0, apart: d.aparte ? 180 : 0 };
  const scale = Math.min(1.45, room / Object.values(sizes).reduce((a, b) => a + b, 0));
  let y = from + (room - Object.values(sizes).reduce((a, b) => a + b, 0) * scale) / 2;

  /** El texto y su detalle, al mayor tamaño que quepa dentro de la caja. */
  const inBox = (node: Node, font: Font, from: number, color: string, left: number, top: number, width: number, height: number) => {
    const blocks = together(
      from,
      22,
      (size) => [fit(x, node.texto, font, size, width - 36, 2, 1.12), ...(node.detalle ? [fit(x, node.detalle, "medium", Math.min(34, Math.max(22, size * 0.68)), width - 36, 2, 1.2)] : [])],
      (made) => made.reduce((total, b) => total + b.height, 0) <= height - 24,
    );
    if (!blocks) throw new Error("El mapa no cabe: acorta los textos o quita una fila");
    centerText(x, blocks, color, left + width / 2, top, height);
  };
  const box = (node: Node, color: string, left: number, top: number, width: number, height: number) => {
    framed(x, color, NIGHT, left, top, width, height, 22);
    inBox(node, "strong", 44, NIGHT, left, top, width, height);
  };
  /** Una fila de cajas a todo el ancho; devuelve el centro de cada una. */
  const row = (nodes: Node[], color: string, top: number, height: number) => {
    const width = (INNER - 24 * (nodes.length - 1)) / nodes.length;
    return nodes.map((node, i) => {
      const left = MARGIN + i * (width + 24);
      box(node, color, left, top, width, height);
      return left + width / 2;
    });
  };
  /** Líneas entre los puntos de arriba y los de abajo, unidas por una barra, con la punta de flecha abajo. */
  const wires = (above: number[], below: number[], top: number, bottom: number) => {
    const middle = (top + bottom) / 2;
    const all = [...above, ...below];
    x.fillStyle = c.ink;
    for (const px of above) x.fillRect(px - 2.5, top, 5, middle - top + 2.5);
    for (const px of below) {
      x.fillRect(px - 2.5, middle - 2.5, 5, bottom - middle - 18);
      x.beginPath();
      x.moveTo(px - 15, bottom - 26);
      x.lineTo(px + 15, bottom - 26);
      x.lineTo(px, bottom - 3);
      x.fill();
    }
    x.fillRect(Math.min(...all) - 2.5, middle - 2.5, Math.max(...all) - Math.min(...all) + 5, 5);
  };

  if (d.entradas) {
    const inputs = row(d.entradas, c.from, y, sizes.inputs * scale);
    y += sizes.inputs * scale;
    wires(inputs, [W / 2], y, y + sizes.wireIn * scale);
    y += sizes.wireIn * scale;
  }
  const [width, height] = [620, sizes.center * scale];
  framed(x, c.center[0], NIGHT, (W - width) / 2, y, width, height, 22);
  inBox(d.centro, "title", 72, c.center[1], (W - width) / 2, y, width, height);
  y += height;
  const wireTop = y;
  y += sizes.wire * scale;
  wires([W / 2], row(d.destinos, c.to, y, sizes.targets * scale), wireTop, y);
  y += sizes.targets * scale;
  if (d.aparte) {
    const caption = fit(x, d.aparte.rotulo, "strong", 38, INNER, 1, 1.2);
    paint(x, caption, c.ink, MARGIN, y + sizes.caption * scale - caption.height - 14);
    row(d.aparte.destinos, c.apart, y + sizes.caption * scale, sizes.apart * scale);
  }
  return [c.ink, c.ink];
}

function sign(x: Ctx, signature: Signature, [name, web]: Ink) {
  if (!signature) return;
  label(x, signature.name, "strong", 30, name, MARGIN, H - 64);
  label(x, signature.web, "strong", 30, web, W - MARGIN, H - 64, "right");
}

/** Un lienzo vacío con las letras cargadas. */
export function newCanvas() {
  registerFonts();
  const canvas = createCanvas(W, H);
  return { canvas, x: canvas.getContext("2d") };
}

/** En JPEG: con fotos, un PNG pesaría diez veces más (e Instagram no admite otra cosa). */
export const toJpeg = (canvas: Canvas) => canvas.toBuffer("image/jpeg", 93);

function paintLayout(x: Ctx, input: LinkedinImageInput, look: number): Ink {
  switch (input.tipo) {
    case "cambio":
      return changeLayout(x, input, look);
    case "esquema":
      return partsLayout(x, input, look);
    case "chats":
      return chatsLayout(x, input, look);
    case "editor":
      return editorLayout(x, input, look);
    case "mapa":
      return mapLayout(x, input, look);
  }
}

/** Dibuja la imagen del post. `look` (de 0 a 2) son los colores: los elige `nextLook`. */
export async function drawLinkedinImage(input: LinkedinImageInput, signature: Signature, look = 0): Promise<Buffer> {
  const { canvas, x } = newCanvas();
  sign(x, signature, paintLayout(x, input, look));
  return toJpeg(canvas);
}
