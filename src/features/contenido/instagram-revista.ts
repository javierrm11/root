import "server-only";
import { box, chip, drawCover, INK, INNER, M, paintTitle, phone, PHONE, type Draw, type Of } from "./instagram-kit";
import { drawIcon, fit, label, paint, setFont, WHITE, type Ctx } from "./linkedin-image";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W } from "./linkedin-image-input";

// Diseño «revista» (spec 029): papel, filetes finos en vez de tarjetas y el número de página arriba.

/** Donde acaba el contenido. */
const END = H - 84;
const TOP = 176;

const PALETTES = [
  [
    { bg: "#fbf6f5", fg: "#2a0a14", soft: "#6b4a54", accent: "#a3123a", rule: "#dcc6ca", panel: "#efd6da", bad: "#b3261e", stripe: "#a3123a" },
    { bg: "#efd6da", fg: "#2a0a14", soft: "#5d3c47", accent: "#8f0f33", rule: "#cfa9b1", panel: "#fbf6f5", bad: "#a31515", stripe: "#a3123a" },
    { bg: "#5c0f27", fg: "#fff4f2", soft: "#eccbd2", accent: "#ffb3a6", rule: "#8d4157", panel: "#7a2741", bad: "#ffb3a6", stripe: "#a3123a" },
  ],
  [
    { bg: "#f6f8f4", fg: "#0c2219", soft: "#47594f", accent: "#0f6b47", rule: "#c9d6ca", panel: "#d5e5d5", bad: "#b3261e", stripe: "#0f6b47" },
    { bg: "#d5e5d5", fg: "#0c2219", soft: "#3c5046", accent: "#0b5a3b", rule: "#a9c3ae", panel: "#f6f8f4", bad: "#a31515", stripe: "#0f6b47" },
    { bg: "#0f3a2a", fg: "#f1f8ee", soft: "#c0d7c6", accent: "#d9ee7c", rule: "#39664f", panel: "#1c4e3a", bad: "#ffb4a8", stripe: "#0f6b47" },
  ],
] as const;
type Theme = (typeof PALETTES)[number][number];

const title = (x: Ctx, text: string, size: number, maxLines: number) => fit(x, text, "title", size, INNER, maxLines, 1.08, -0.03);

function rule(x: Ctx, color: string, top: number, left = M, width = INNER) {
  x.fillStyle = color;
  x.fillRect(left, top, width, 3);
}

async function coverLayout(x: Ctx, d: Of<"portada">, theme: Theme) {
  let y = TOP;
  if (d.etiqueta) {
    label(x, d.etiqueta, "strong", 34, theme.accent, M, y + 28);
    y += 62;
  }
  y = paintTitle(x, title(x, d.titular, 112, 4), theme, d.destacado, M, y) + 56;
  if (d.foto) return drawCover(x, d.foto, 0, y, W, H - y);
  box(x, 0, y, W, H - y, 0, theme.panel);
  const left = W - M - PHONE.width;
  await phone(x, d.pantalla!, left, y + 60, 860);
  chip(x, "Ejemplo", M, y + 60, theme.fg, theme.bg);
}

/** El móvil en una franja de color de lado a lado y las notas debajo, en columnas. */
async function screenLayout(x: Ctx, d: Of<"pantalla">, theme: Theme) {
  const top = paintTitle(x, title(x, d.titular, 88, 2), theme, d.destacado, M, TOP) + 44;
  const gap = 56;
  const width = (INNER - gap * (d.notas.length - 1)) / d.notas.length;
  const notes = d.notas.map((n) => fit(x, n, "strong", 34, width, 5, 1.26));
  const size = Math.min(...notes.map((n) => n.size));
  const fitted = d.notas.map((n) => fit(x, n, "strong", size, width, 5, 1.26));
  const from = END - Math.max(...fitted.map((n) => n.height)) - 6;
  const end = from - 44;
  box(x, 0, top, W, end - top, 0, theme.panel);
  x.save();
  x.beginPath();
  x.rect(0, top, W, end - top);
  x.clip();
  await phone(x, d.pantalla, (W - PHONE.width) / 2, top + 44, end - top - 64);
  x.restore();
  chip(x, "Ejemplo", 36, top + 44, theme.fg, theme.bg, 26);
  fitted.forEach((n, i) => {
    const left = M + i * (width + gap);
    if (i > 0) box(x, left - gap / 2 - 1.5, from, 3, END - from, 0, theme.rule);
    paint(x, n, d.tono === "mal" && i === notes.length - 1 ? theme.bad : theme.fg, left, from);
  });
}

async function noticeLayout(x: Ctx, d: Of<"aviso">, theme: Theme) {
  const top = paintTitle(x, title(x, d.titular, 92, 3), theme, d.destacado, M, TOP) + 48;
  const foot = d.pie ? fit(x, d.pie, "medium", 38, INNER, 2, 1.3) : null;
  const end = foot ? END - foot.height - 40 : H;
  await drawCover(x, d.foto, 0, top, W, end - top);
  chip(x, "Ejemplo", 36, top + 36, WHITE, INK, 26);
  const card = 92 + 62 + d.aviso.lineas.length * 46;
  const [left, width] = [M, INNER - 90];
  const from = end - card - 56;
  box(x, left, from, width, card, 0, WHITE);
  box(x, left, from, 14, card, 0, theme.stripe);
  await drawIcon(x, d.aviso.icono, left + 54, from + 48, 58, "#1c1c1c", 1.8);
  const room = width - 150 - 40;
  let y = paint(x, fit(x, d.aviso.titulo, "title", 42, room, 1, 1.3), "#1c1c1c", left + 150, from + 42) + 8;
  for (const line of d.aviso.lineas) y = paint(x, fit(x, line, "medium", 32, room, 1, 1.42), "#555555", left + 150, y);
  if (foot) paint(x, foot, theme.fg, M, end + 40);
}

/** Filas separadas por filetes, todas igual de altas y pegadas abajo. */
function rows(x: Ctx, theme: Theme, from: number, count: number, max: number) {
  const height = Math.min(max, (END - from) / count);
  const start = END - height * count;
  return Array.from({ length: count }, (_, i) => {
    rule(x, theme.rule, start + i * height);
    return { top: start + i * height, height };
  });
}

type RowText = { texto: string; detalle?: string };
/** Tamaños del texto de una fila, de más a menos: título, detalle y líneas del detalle. */
const LEVELS = [[46, 34, 2], [40, 30, 2], [40, 30, 1], [34, 27, 1]] as const;

function rowBlocks(x: Ctx, d: RowText, room: number, level: number) {
  const [big, small, lines] = LEVELS[level];
  const text = fit(x, d.texto, "title", big, room, 2, 1.14);
  const detail = d.detalle ? fit(x, d.detalle, "medium", small, room, lines, 1.3) : null;
  return { text, detail, height: text.height + (detail ? detail.height + 10 : 0) };
}

/** El mayor tamaño con el que la fila respira entre sus filetes. */
function rowLevel(x: Ctx, d: RowText, room: number, height: number) {
  const level = LEVELS.findIndex((_, i) => rowBlocks(x, d, room, i).height <= height - 40);
  return level < 0 ? LEVELS.length - 1 : level;
}

/** Texto y detalle centrados en la altura de su fila. */
function rowText(x: Ctx, d: RowText, theme: Theme, left: number, top: number, room: number, height: number, level = rowLevel(x, d, room, height)) {
  const row = rowBlocks(x, d, room, level);
  const end = paint(x, row.text, theme.fg, left, top + (height - row.height) / 2);
  if (row.detail) paint(x, row.detail, theme.soft, left, end + 10);
}

async function listLayout(x: Ctx, d: Of<"lista">, theme: Theme) {
  const from = paintTitle(x, title(x, d.titular, 92, 3), theme, d.destacado, M, TOP) + 50;
  const all = rows(x, theme, from, d.filas.length, 270);
  const level = Math.max(...d.filas.map((f) => rowLevel(x, f, INNER - 140, all[0].height)));
  for (const [i, row] of all.entries()) {
    await drawIcon(x, d.filas[i].icono, M + 4, row.top + row.height / 2 - 38, 76, theme.accent, 1.5);
    rowText(x, d.filas[i], theme, M + 140, row.top, INNER - 140, row.height, level);
  }
}

/** Una tabla de dos columnas: lo de hoy, apagado; lo que quedaría, con fuerza. */
function compareLayout(x: Ctx, d: Of<"comparacion">, theme: Theme) {
  const from = paintTitle(x, title(x, d.titular, 92, 3), theme, d.destacado, M, TOP) + 56;
  const width = (INNER - 72) / 2;
  const sides = [
    { ...d.antes, head: theme.soft, ink: theme.soft },
    { ...d.despues, head: theme.accent, ink: theme.fg },
  ];
  const name = Math.min(...sides.map((s) => fit(x, s.etiqueta, "title", 46, width, 1).size));
  const count = Math.max(d.antes.puntos.length, d.despues.puntos.length);
  const height = Math.min(250, (END - from - 110) / count);
  const start = END - 110 - height * count;
  // El mismo tamaño en toda la tabla: el mayor con el que cada punto cabe en su celda.
  const fits = (size: number) => sides.every((s) => s.puntos.every((p) => fit(x, p, "strong", size, width, 5, 1.22).height <= height - 52));
  let size = Math.min(...sides.flatMap((s) => s.puntos.map((p) => fit(x, p, "strong", 42, width, 5, 1.22).size)));
  while (size > 24 && !fits(size)) size -= 2;
  box(x, W / 2 - 1.5, start, 3, END - start, 0, theme.rule);
  for (const [i, side] of sides.entries()) {
    const left = M + i * (width + 72);
    paint(x, fit(x, side.etiqueta, "title", name, width, 1, 1.5), side.head, left, start);
    side.puntos.forEach((p, j) => {
      const top = start + 110 + j * height;
      rule(x, theme.rule, top, left, width);
      paint(x, fit(x, p, "strong", size, width, 5, 1.22), side.ink, left, top + 32);
    });
  }
}

async function stepsLayout(x: Ctx, d: Of<"pasos">, theme: Theme) {
  const from = paintTitle(x, title(x, d.titular, 92, 3), theme, d.destacado, M, TOP) + 50;
  for (const [i, row] of rows(x, theme, from, d.pasos.length, 300).entries()) {
    const step = d.pasos[i];
    const middle = row.top + row.height / 2;
    label(x, String(i + 1), "title", 150, theme.accent, M, middle + 53);
    let room = INNER - 170;
    if (step.foto) {
      const size = Math.min(210, row.height - 50);
      await drawCover(x, step.foto, M + INNER - size, middle - size / 2, size, size);
      room -= size + 36;
    } else if (step.muestra) {
      const quote = fit(x, `«${step.muestra}»`, "strong", 31, 210, 3, 1.24);
      setFont(x, "strong", quote.size);
      room -= Math.max(...quote.lines.map((l) => x.measureText(l).width)) + 36;
      quote.lines.forEach((l, j) => label(x, l, "strong", quote.size, theme.accent, M + INNER, middle - quote.height / 2 + (j + 0.8) * quote.size * quote.leading, "right"));
    }
    rowText(x, step, theme, M + 170, row.top, room, row.height);
  }
}

function closingLayout(x: Ctx, d: Of<"cierre">, theme: Theme) {
  let y = paintTitle(x, title(x, d.titular, 116, 3), theme, d.destacado, M, TOP + 10) + 40;
  y = paint(x, fit(x, d.apoyo, "medium", 42, INNER - 60, 4, 1.34), theme.soft, M, y);
  const note = fit(x, d.nota, "strong", 42, INNER, 2, 1.24);
  const word = fit(x, d.palabra, "title", 200, INNER, 1, 1.1, -0.03);
  const end = END - note.height - 44;
  const start = Math.max(y + 40, end - word.height - 130);
  rule(x, theme.rule, start);
  label(x, "Mensaje directo", "strong", 34, theme.soft, M, start + 70);
  paint(x, word, theme.accent, M, end - word.height - 20);
  rule(x, theme.rule, end);
  paint(x, note, theme.fg, M, end + 42);
}

export const drawRevista: Draw = async (x, slide, { look, turn, index, total, signature }) => {
  const theme = PALETTES[look][turn];
  box(x, 0, 0, W, H, 0, theme.bg);
  if (signature) label(x, signature.web, "strong", 32, theme.fg, M, 96);
  if (total > 1) label(x, `${index} / ${total}${index < total ? "  →" : ""}`, "strong", 32, theme.fg, W - M, 96, "right");
  rule(x, theme.rule, 126);
  if (slide.tipo === "portada") await coverLayout(x, slide, theme);
  else if (slide.tipo === "pantalla") await screenLayout(x, slide, theme);
  else if (slide.tipo === "aviso") await noticeLayout(x, slide, theme);
  else if (slide.tipo === "lista") await listLayout(x, slide, theme);
  else if (slide.tipo === "comparacion") compareLayout(x, slide, theme);
  else if (slide.tipo === "pasos") await stepsLayout(x, slide, theme);
  else closingLayout(x, slide, theme);
};
