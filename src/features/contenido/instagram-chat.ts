import "server-only";
import { box, chip, drawCover, INNER, M, paintTitle, phone, PHONE, type Draw, type Of } from "./instagram-kit";
import { drawIcon, fit, label, paint, setFont, WHITE, type Block, type Ctx, type Signature } from "./linkedin-image";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W } from "./linkedin-image-input";

// Diseño «chat» (spec 029): todo el carrusel es una conversación. El titular y las ideas son mensajes que te llegan; las
// respuestas salen a la derecha, en el color vivo.

/** Donde acaba el contenido. */
const END = H - 76;
const TOP = 176;

const PALETTES = [
  [
    { bg: "#d3eedd", fg: "#0d2b1f", soft: "#3b5a4b", mine: "#0f7a48", mineFg: WHITE, its: WHITE, itsFg: "#0d2b1f", accent: "#0f7a48", dot: "#c0e2cd", bad: "#b3261e", live: "#0f7a48" },
    { bg: "#f1f7f0", fg: "#0d2b1f", soft: "#4b6457", mine: "#0f7a48", mineFg: WHITE, its: "#d6ecdd", itsFg: "#0d2b1f", accent: "#0b6a3d", dot: "#e1ece0", bad: "#b3261e", live: "#0f7a48" },
    { bg: "#0e3b2b", fg: WHITE, soft: "#bcd8c9", mine: "#8fe8b4", mineFg: "#0d2b1f", its: "#1d5641", itsFg: WHITE, accent: "#8fe8b4", dot: "#154936", bad: "#c8321f", live: "#0f7a48" },
  ],
  [
    { bg: "#e4defa", fg: "#21123f", soft: "#55467a", mine: "#5b34c4", mineFg: WHITE, its: WHITE, itsFg: "#21123f", accent: "#5b34c4", dot: "#d5ccf3", bad: "#b3261e", live: "#5b34c4" },
    { bg: "#f7f4ff", fg: "#21123f", soft: "#5f5380", mine: "#5b34c4", mineFg: WHITE, its: "#e4defa", itsFg: "#21123f", accent: "#4f2bb0", dot: "#eae4fb", bad: "#b3261e", live: "#5b34c4" },
    { bg: "#28164f", fg: WHITE, soft: "#cfc4ee", mine: "#ffcf5c", mineFg: "#21123f", its: "#45307a", itsFg: WHITE, accent: "#ffcf5c", dot: "#331f60", bad: "#c8321f", live: "#5b34c4" },
  ],
];
type Theme = (typeof PALETTES)[number][number];

/** Un mensaje: los que llegan, con la punta abajo a la izquierda; los tuyos, a la derecha. */
function bubble(x: Ctx, color: string, left: number, top: number, width: number, height: number, mine = false, radius = 46) {
  box(x, left, top, width, height, mine ? [radius, radius, 8, radius] : [radius, radius, radius, 8], color);
}

const widest = (x: Ctx, block: Block) => {
  setFont(x, block.font, block.size);
  return Math.max(...block.lines.map((l) => x.measureText(l).width));
};

/** Un mensaje tuyo, pegado a la derecha. Devuelve dónde acaba. */
function reply(x: Ctx, text: string, theme: Theme, top: number, max: number, size: number, maxLines = 3, right = W - M) {
  const block = fit(x, text, "strong", size, max - size * 1.6, maxLines, 1.24);
  const width = widest(x, block) + size * 1.6;
  bubble(x, theme.mine, right - width, top, width, block.height + size * 1.1, true, Math.min(46, size));
  paint(x, block, theme.mineFg, right - width + size * 0.8, top + size * 0.55);
  return top + block.height + size * 1.1;
}

/** El titular, en un mensaje que llega. */
function title(x: Ctx, d: { titular: string; destacado?: string }, theme: Theme, size: number, maxLines: number, top = TOP) {
  const block = fit(x, d.titular, "strong", size, INNER - 112, maxLines, 1.1, -0.03);
  bubble(x, theme.its, M, top, INNER, block.height + 84, false, 56);
  paintTitle(x, block, { fg: theme.itsFg, accent: theme.accent }, d.destacado, M + 56, top + 40);
  return top + block.height + 84;
}

async function coverLayout(x: Ctx, d: Of<"portada">, theme: Theme) {
  const y = title(x, d, theme, 112, 4) + 34;
  if (d.foto) {
    // Como una foto enviada, con su marco.
    const [left, height] = [M + 120, END - y];
    bubble(x, theme.mine, left, y, W - M - left, height, true, 56);
    await drawCover(x, d.foto, left + 14, y + 14, W - M - left - 28, height - 28, 44);
    return;
  }
  await phone(x, d.pantalla!, W - M - PHONE.width, y + 10, 860);
  chip(x, "Ejemplo", M, y + 30, theme.fg, theme.bg);
}

/** El móvil a un lado y las notas, como mensajes, al otro. */
async function screenLayout(x: Ctx, d: Of<"pantalla">, theme: Theme, turn: number) {
  const top = title(x, d, theme, 80, 2) + 40;
  const right = turn === 1;
  const side = INNER - PHONE.width - 30;
  await phone(x, d.pantalla, right ? W - M - PHONE.width : M, top, H - top);
  const left = right ? M - 20 : W - M - side + 20;
  chip(x, "Ejemplo", left, top + 20, theme.fg, theme.bg);
  const notes = d.notas.map((n) => fit(x, n, "strong", 37, side - 52, 6, 1.2));
  const gap = 32;
  const total = notes.reduce((sum, n) => sum + n.height + 56 + gap, -gap);
  let y = top + 110 + Math.max(0, (END - top - 110 - total) / 2);
  notes.forEach((n, i) => {
    const bad = d.tono === "mal" && i === notes.length - 1;
    bubble(x, bad ? theme.bad : theme.mine, left, y, side, n.height + 56, !right, 34);
    y = paint(x, n, bad ? WHITE : theme.mineFg, left + 26, y + 28) + 28 + gap;
  });
}

async function noticeLayout(x: Ctx, d: Of<"aviso">, theme: Theme) {
  const top = title(x, d, theme, 88, 2) + 34;
  const foot = d.pie ? fit(x, d.pie, "strong", 38, INNER - 180, 2, 1.24) : null;
  const end = foot ? END - foot.height - 42 - 30 : END;
  const card = 96 + 54 + d.aviso.lineas.length * 44;
  const photoEnd = end - 70;
  bubble(x, theme.its, M, top, INNER - 90, photoEnd - top, false, 56);
  await drawCover(x, d.foto, M + 14, top + 14, INNER - 118, photoEnd - top - 28, 44);
  chip(x, "Ejemplo", M + 44, top + 44, WHITE, "#15221c");
  const left = M + 120;
  const width = INNER - 120;
  x.save();
  x.shadowColor = "rgba(8,20,16,0.35)";
  x.shadowBlur = 50;
  x.shadowOffsetY = 18;
  box(x, left, end - card, width, card, 44, WHITE);
  x.restore();
  box(x, left + 34, end - card / 2 - 50, 100, 100, 50, theme.live);
  await drawIcon(x, d.aviso.icono, left + 58, end - card / 2 - 26, 52, WHITE, 2.3);
  const room = width - 170 - 36;
  let y = paint(x, fit(x, d.aviso.titulo, "strong", 42, room, 1, 1.24), "#15221c", left + 166, end - card + 44) + 6;
  for (const line of d.aviso.lineas) y = paint(x, fit(x, line, "medium", 32, room, 1, 1.36), "#56645d", left + 166, y);
  if (foot) reply(x, d.pie!, theme, end + 30, INNER, 38, 2);
}

/** Cada fila es un mensaje; uno sí y otro no, algo más a la derecha. */
async function listLayout(x: Ctx, d: Of<"lista">, theme: Theme) {
  const from = title(x, d, theme, 92, 3) + 36;
  const gap = 26;
  const count = d.filas.length;
  const height = Math.min(230, (END - from - gap * (count - 1)) / count);
  const start = from + Math.max(0, (END - from - height * count - gap * (count - 1)) / 2);
  for (const [i, row] of d.filas.entries()) {
    const top = start + i * (height + gap);
    const mine = i % 2 === 0;
    const left = mine ? M + 90 : M;
    const [bg, fg] = mine ? [theme.mine, theme.mineFg] : [theme.its, theme.itsFg];
    bubble(x, bg, left, top, INNER - 90, height, mine, 50);
    await drawIcon(x, row.icono, left + 48, top + height / 2 - 36, 72, fg, 1.9);
    const room = INNER - 90 - 160 - 40;
    const text = fit(x, row.texto, "strong", height < 190 ? 40 : 46, room, 2, 1.14);
    const detail = row.detalle ? fit(x, row.detalle, "medium", height < 190 ? 29 : 32, room, height < 190 ? 1 : 2, 1.26) : null;
    const y = paint(x, text, fg, left + 160, top + (height - text.height - (detail ? detail.height + 8 : 0)) / 2);
    if (detail) paint(x, detail, fg, left + 160, y + 8);
  }
}

/** Dos mensajes enfrentados: a la izquierda lo de hoy, a la derecha cómo quedaría. */
async function compareLayout(x: Ctx, d: Of<"comparacion">, theme: Theme) {
  const from = title(x, d, theme, 88, 2) + 36;
  const gap = 30;
  const width = INNER - 110;
  const sides = [
    { ...d.antes, bg: theme.its, fg: theme.itsFg, icon: "x" as const, left: M, mine: false },
    { ...d.despues, bg: theme.mine, fg: theme.mineFg, icon: "check" as const, left: M + 110, mine: true },
  ];
  const height = Math.min(430, (END - from - gap) / 2);
  const start = from + (END - from - gap - height * 2) / 2;
  for (const [i, side] of sides.entries()) {
    const top = start + i * (height + gap);
    bubble(x, side.bg, side.left, top, width, height, side.mine, 54);
    const head = paint(x, fit(x, side.etiqueta, "title", 46, width - 100, 1, 1.2), side.fg, side.left + 50, top + 32) + 10;
    const step = (top + height - 28 - head) / side.puntos.length;
    for (const [j, p] of side.puntos.entries()) {
      const text = fit(x, p, "medium", 38, width - 160, step > 96 ? 2 : 1, 1.16);
      const middle = head + (j + 0.5) * step;
      await drawIcon(x, side.icon, side.left + 48, middle - 20, 40, side.fg, 3.2);
      paint(x, text, side.fg, side.left + 110, middle - text.height / 2);
    }
  }
}

/** Cada paso es un mensaje y su muestra, la respuesta. */
async function stepsLayout(x: Ctx, d: Of<"pasos">, theme: Theme) {
  const from = title(x, d, theme, 88, 2) + 34;
  const count = d.pasos.length;
  const each = Math.min(330, (END - from) / count);
  const start = from + (END - from - each * count) / 2;
  for (const [i, step] of d.pasos.entries()) {
    const top = start + i * each;
    const answer = Boolean(step.foto || step.muestra);
    const height = each - (answer ? 92 : 24);
    const width = INNER - 110;
    bubble(x, theme.its, M, top, width, height, false, 46);
    box(x, M + 36, top + height / 2 - 44, 88, 88, 44, theme.accent);
    label(x, String(i + 1), "title", 48, theme.its, M + 80, top + height / 2 + 17, "center");
    const room = width - 156 - 36;
    const text = fit(x, step.texto, "strong", 46, room, 1, 1.16);
    const detail = step.detalle ? fit(x, step.detalle, "medium", 32, room, 1, 1.26) : null;
    const y = paint(x, text, theme.itsFg, M + 156, top + (height - text.height - (detail ? detail.height + 6 : 0)) / 2);
    if (detail) paint(x, detail, theme.itsFg, M + 156, y + 6);
    if (step.foto) {
      bubble(x, theme.mine, W - M - 260, top + height - 34, 260, 116, true, 34);
      await drawCover(x, step.foto, W - M - 252, top + height - 26, 244, 100, 28);
    } else if (step.muestra) reply(x, step.muestra, theme, top + height - 10, 560, 36, 1);
  }
}

async function closingLayout(x: Ctx, d: Of<"cierre">, theme: Theme) {
  let y = title(x, d, theme, 112, 3) + 28;
  const support = fit(x, d.apoyo, "medium", 42, INNER - 170, 4, 1.3);
  bubble(x, theme.its, M, y, INNER - 90, support.height + 68, false, 48);
  paint(x, support, theme.itsFg, M + 44, y + 34);
  y += support.height + 68;
  const note = fit(x, d.nota, "strong", 38, INNER, 2, 1.24);
  // La barra de escribir, abajo del todo, como en cualquier chat.
  const bar = END - 104;
  box(x, M, bar, INNER - 128, 104, 52, theme.its);
  label(x, "Escribe un mensaje…", "medium", 36, theme.itsFg, M + 48, bar + 65);
  box(x, W - M - 104, bar, 104, 104, 52, theme.mine);
  await drawIcon(x, "send", W - M - 76, bar + 30, 46, theme.mineFg, 2.4);
  const noteTop = bar - 34 - note.height;
  paint(x, note, theme.fg, M, noteTop);
  const word = fit(x, d.palabra, "title", 104, INNER - 120, 1, 1.1);
  const [width, height] = [widest(x, word) + 110, word.height + 76];
  const top = y + Math.max(24, (noteTop - y - height) / 2);
  bubble(x, theme.mine, W - M - width, top, width, height, true, 60);
  paint(x, word, theme.mineFg, W - M - width + 55, top + 38);
}

/** La cabecera del chat: quién escribe y por dónde va el carrusel. */
async function header(x: Ctx, theme: Theme, signature: Signature, tag: string | undefined, index: number, total: number) {
  box(x, M, 66, 76, 76, 38, theme.mine);
  if (signature) label(x, signature.name[0], "title", 42, theme.mineFg, M + 38, 119, "center");
  else await drawIcon(x, "message-circle", M + 19, 85, 38, theme.mineFg, 2.4);
  if (signature) label(x, signature.web, "strong", 36, theme.fg, M + 98, 117);
  const right = tag ?? (total > 1 ? `${index} de ${total}${index < total ? "  →" : ""}` : "");
  label(x, right, "strong", 30, theme.soft, W - M, 115, "right");
}

export const drawChat: Draw = async (x, slide, { look, turn, index, total, signature }) => {
  const theme = PALETTES[look][turn];
  box(x, 0, 0, W, H, 0, theme.bg);
  for (let row = 0; row * 54 < H + 54; row++) {
    for (let px = row % 2 ? 27 : 0; px <= W; px += 54) box(x, px - 4, row * 54 - 4, 8, 8, 4, theme.dot);
  }
  await header(x, theme, signature, slide.tipo === "portada" ? slide.etiqueta : undefined, index, total);
  if (slide.tipo === "portada") await coverLayout(x, slide, theme);
  else if (slide.tipo === "pantalla") await screenLayout(x, slide, theme, turn);
  else if (slide.tipo === "aviso") await noticeLayout(x, slide, theme);
  else if (slide.tipo === "lista") await listLayout(x, slide, theme);
  else if (slide.tipo === "comparacion") await compareLayout(x, slide, theme);
  else if (slide.tipo === "pasos") await stepsLayout(x, slide, theme);
  else await closingLayout(x, slide, theme);
};
