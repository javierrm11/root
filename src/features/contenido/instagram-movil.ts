import "server-only";
import { box, chip, drawCover, GREY, INK, INNER, M, paintTitle, phone, PHONE, veil, type Draw, type Of } from "./instagram-kit";
import { drawIcon, fit, label, NIGHT, paint, setFont, WHITE, type Ctx, type Signature } from "./linkedin-image";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W } from "./linkedin-image-input";

// Diseño «movil» (spec 027): el producto a la vista en un móvil grande, titulares en Poppins y tarjetas redondas.

/** Donde acaba el contenido y empieza la firma. */
const BOTTOM = 1190;

/** Cada juego de colores: un fondo oscuro, uno claro y uno vivo, y los tonos que salen de ellos. */
const PALETTES = [
  { night: NIGHT, nightCard: "#14294a", nightPill: "#24406b", pale: "#eef4fb", bright: "#4fc3ff", accent: "#0b7fd0", deep: "#0a3f94", tint: "#d9ecfb", tintFg: "#0b63b5", muted: "#dce5f0", mutedBright: "#a9e0ff" },
  { night: "#231437", nightCard: "#392650", nightPill: "#503a6b", pale: "#fdf5ea", bright: "#ffb454", accent: "#b04f00", deep: "#7a2a06", tint: "#ffe5c2", tintFg: "#8a4300", muted: "#efe3d2", mutedBright: "#ffdcab" },
];
type Palette = (typeof PALETTES)[number];

function themeOf(p: Palette, turn: 0 | 1 | 2) {
  const light = { ...p, kind: "claro", fg: p.night, card: WHITE, cardFg: p.night, cardSoft: GREY, chip: p.night, chipFg: WHITE };
  if (turn === 0) return { ...light, kind: "noche", bg: p.night, fg: WHITE, accent: p.bright, bad: "#ff9d8f", card: p.nightCard, cardFg: WHITE, cardSoft: "#b4c3da", chip: WHITE, chipFg: p.night, button: p.bright, arrow: p.night };
  if (turn === 1) return { ...light, bg: p.pale, bad: "#d3382a", button: p.bright, arrow: p.night };
  return { ...light, kind: "vivo", bg: p.bright, accent: p.deep, bad: "#8a1509", button: p.night, arrow: p.bright };
}
type Theme = ReturnType<typeof themeOf>;

function headline(x: Ctx, d: { titular: string; destacado?: string }, theme: Theme, top: number, size: number, maxLines: number, bottom = false) {
  const block = fit(x, d.titular, "title", size, INNER, maxLines, 1.06, -0.03);
  return paintTitle(x, block, theme, d.destacado, M, bottom ? top - block.height : top);
}

async function coverLayout(x: Ctx, d: Of<"portada">, theme: Theme) {
  if (d.foto) {
    // Portada de foto: la imagen manda y se funde en el fondo, con el titular abajo.
    await drawCover(x, d.foto, 0, 0, W, 1000);
    veil(x, theme.bg, 0, 1000, [[0, 0.1], [0.45, 0.08], [0.8, 0.86], [0.98, 1], [1, 1]]);
    const end = 1150;
    headline(x, d, theme, end, 124, 4, true);
    if (d.etiqueta) chip(x, d.etiqueta, M, M, theme.accent, theme.night, 30);
    return;
  }
  let y = M;
  if (d.etiqueta) {
    chip(x, d.etiqueta, M, y, theme.accent, theme.night, 30);
    y += 90;
  }
  y = headline(x, d, theme, y, 112, 3) + 56;
  const left = (W - PHONE.width) / 2;
  // Aquí el móvil solo asoma: su contenido va a tamaño normal y se corta por abajo.
  await phone(x, d.pantalla!, left, y, 860);
  chip(x, "Ejemplo", left + PHONE.width + 22, y + 130, theme.chip, theme.chipFg);
  veil(x, theme.bg, 1090, H - 1090, [[0, 0], [0.5, 1], [1, 1]]);
}

/** El móvil a un lado y las notas al otro. En claro va a la izquierda; en los demás, a la derecha. */
async function screenLayout(x: Ctx, d: Of<"pantalla">, theme: Theme) {
  const top = headline(x, d, theme, M - 6, 88, 2) + 52;
  const phoneLeft = theme.kind === "claro" ? M : W - M - PHONE.width;
  const notesLeft = theme.kind === "claro" ? M + PHONE.width + 40 : M;
  const room = BOTTOM - 30 - top;
  await phone(x, d.pantalla, phoneLeft, top, room);
  veil(x, theme.bg, 1110, H - 1110, [[0, 0], [0.42, 1], [1, 1]]);
  chip(x, "Ejemplo", notesLeft, top + 36, theme.chip, theme.chipFg);
  const notes = d.notas.map((n) => fit(x, n, "strong", 40, INNER - PHONE.width - 40, 5, 1.2));
  const gap = 58;
  const height = notes.reduce((sum, n) => sum + n.height + gap, -gap);
  let y = top + 130 + Math.max(0, (room - 170 - height) / 2);
  notes.forEach((n, i) => {
    y = paint(x, n, d.tono === "mal" && i === notes.length - 1 ? theme.bad : theme.fg, notesLeft, y) + gap;
  });
}

/** El resultado: una foto del negocio y el aviso que le llega al dueño. */
async function noticeLayout(x: Ctx, d: Of<"aviso">, theme: Theme) {
  const top = headline(x, d, theme, M - 6, 92, 2) + 48;
  const foot = d.pie ? fit(x, d.pie, "medium", 38, INNER, 2, 1.3) : null;
  const end = BOTTOM - 16 - (foot ? foot.height + 40 : 0);
  const card = 112 + d.aviso.lineas.length * 42 + 12;
  const photo = end - card / 2 - top;
  await drawCover(x, d.foto, M, top, INNER, photo, 48);
  chip(x, "Ejemplo", M + 28, top + 28, WHITE, NIGHT);
  x.save();
  x.shadowColor = "rgba(4,16,38,0.38)";
  x.shadowBlur = 60;
  x.shadowOffsetY = 24;
  box(x, M + 36, end - card, INNER - 72, card, 38, WHITE);
  x.restore();
  const middle = end - card / 2;
  box(x, M + 68, middle - 54, 108, 108, 30, theme.tint);
  await drawIcon(x, d.aviso.icono, M + 94, middle - 28, 56, theme.tintFg, 2.3);
  const left = M + 206;
  const room = INNER - 72 - 206;
  const title = fit(x, d.aviso.titulo, "strong", 40, room, 1);
  let y = paint(x, title, INK, left, end - card + 32) + 6;
  for (const line of d.aviso.lineas) {
    paint(x, fit(x, line, "medium", 31, room, 1), GREY, left, y);
    y += 42;
  }
  if (foot) paint(x, foot, theme.fg, M, end + 40);
}

/** Reparte `count` tarjetas iguales entre el titular y la firma. */
function cards(from: number, count: number, max: number) {
  const gap = 26;
  const height = Math.min(max, (BOTTOM - from - gap * (count - 1)) / count);
  const start = from + Math.max(0, (BOTTOM - from - height * count - gap * (count - 1)) / 2);
  return { height, top: (i: number) => start + i * (height + gap) };
}

/** Texto y detalle centrados en la altura de su tarjeta. */
function cardText(x: Ctx, d: { texto: string; detalle?: string }, left: number, top: number, room: number, height: number, fg: string, soft: string) {
  // En las tarjetas bajas (cuatro filas) la letra baja un poco y el detalle va en una línea, para que respiren.
  const low = height < 210;
  const text = fit(x, d.texto, "strong", low ? 40 : 46, room, 2, 1.14);
  const detail = d.detalle ? fit(x, d.detalle, "medium", low ? 30 : 32, room, low ? 1 : 2, 1.26) : null;
  const end = paint(x, text, fg, left, top + (height - text.height - (detail ? detail.height + 10 : 0)) / 2);
  if (detail) paint(x, detail, soft, left, end + 10);
}

async function listLayout(x: Ctx, d: Of<"lista">, theme: Theme) {
  const from = headline(x, d, theme, M - 6, 92, 3) + 52;
  const grid = cards(from, d.filas.length, 236);
  for (const [i, row] of d.filas.entries()) {
    const top = grid.top(i);
    box(x, M, top, INNER, grid.height, 40, theme.card);
    const size = 104;
    box(x, M + 40, top + (grid.height - size) / 2, size, size, 30, theme.kind === "noche" ? theme.bright : theme.tint);
    await drawIcon(x, row.icono, M + 66, top + grid.height / 2 - 26, 52, theme.kind === "noche" ? theme.night : theme.tintFg, 2.3);
    cardText(x, row, M + 180, top, INNER - 220, grid.height, theme.cardFg, theme.cardSoft);
  }
}

/** Dos columnas: cómo está hoy y cómo quedaría. */
async function compareLayout(x: Ctx, d: Of<"comparacion">, theme: Theme) {
  const from = headline(x, d, theme, M - 6, 92, 3) + 52;
  const night = theme.kind === "noche";
  const width = (INNER - 28) / 2;
  const sides = [
    { ...d.antes, bg: night ? theme.nightCard : theme.kind === "vivo" ? theme.mutedBright : theme.muted, fg: night ? "#c3d0e4" : "#33435c", icon: "x" as const, mark: night ? "#ff9d8f" : "#b52a1a" },
    { ...d.despues, bg: night ? theme.bright : theme.night, fg: night ? theme.night : WHITE, icon: "check" as const, mark: night ? theme.night : theme.bright },
  ];
  // El mismo tamaño de letra en las dos columnas, también en sus títulos.
  const points = sides.map((s) => s.puntos.map((p) => fit(x, p, "medium", 38, width - 80, 5, 1.22)));
  const name = Math.min(...sides.map((s) => fit(x, s.etiqueta, "title", 48, width - 80, 1).size));
  const rows = Math.max(d.antes.puntos.length, d.despues.puntos.length);
  const height = Math.min(BOTTOM - from, 170 + rows * 236);
  const top = from + (BOTTOM - from - height) / 2;
  let size = Math.min(...points.flat().map((p) => p.size));
  const fits = () => sides.every((s) => s.puntos.every((p) => fit(x, p, "medium", size, width - 80, 5, 1.22).height <= (height - 150) / rows - 66));
  while (size > 24 && !fits()) size -= 2;
  for (const [i, side] of sides.entries()) {
    const left = M + i * (width + 28);
    box(x, left, top, width, height, 44, side.bg);
    paint(x, fit(x, side.etiqueta, "title", name, width - 80, 1), side.fg, left + 40, top + 42);
    const step = (height - 150) / rows;
    for (const [j, text] of side.puntos.entries()) {
      const y = top + 134 + j * step;
      await drawIcon(x, side.icon, left + 36, y, 44, side.mark, 3.4);
      paint(x, fit(x, text, "medium", size, width - 80, 5, 1.22), side.fg, left + 40, y + 56);
    }
  }
}

async function stepsLayout(x: Ctx, d: Of<"pasos">, theme: Theme) {
  const from = headline(x, d, theme, M - 6, 92, 3) + 52;
  const grid = cards(from, d.pasos.length, 262);
  for (const [i, step] of d.pasos.entries()) {
    const top = grid.top(i);
    // El último paso, el resultado, va en contraste.
    const last = i === d.pasos.length - 1;
    const night = theme.kind === "noche";
    const [bg, fg, soft] = last ? (night ? [theme.bright, theme.night, theme.night] : [theme.night, WHITE, "#b4c3da"]) : [theme.card, theme.cardFg, theme.cardSoft];
    box(x, M, top, INNER, grid.height, 40, bg);
    label(x, String(i + 1), "title", 76, last ? fg : theme.accent, M + 72, top + grid.height / 2 + 27, "center");
    let room = INNER - 136 - 44;
    const middle = top + grid.height / 2;
    if (step.foto) {
      await drawCover(x, step.foto, M + INNER - 44 - 230, middle - 80, 230, 160, 26);
      room -= 230 + 32;
    } else if (step.muestra) {
      const sample = fit(x, step.muestra, "strong", 32, 210, 2, 1.2);
      setFont(x, "strong", sample.size);
      const width = Math.max(...sample.lines.map((l) => x.measureText(l).width)) + 56;
      const left = M + INNER - 44 - width;
      const [pill, ink] = last ? (night ? [theme.night, WHITE] : [theme.bright, theme.night]) : night ? [theme.nightPill, WHITE] : [theme.tint, theme.night];
      box(x, left, middle - sample.height / 2 - 24, width, sample.height + 48, [28, 28, 6, 28], pill);
      paint(x, sample, ink, left + 28, middle - sample.height / 2);
      room -= width + 32;
    }
    cardText(x, step, M + 136, top, room, grid.height, fg, soft);
  }
}

/** El cierre: qué se lleva y el mensaje que hay que mandar, tal como se vería. */
function closingLayout(x: Ctx, d: Of<"cierre">, theme: Theme, signature: Signature) {
  let y = headline(x, d, theme, M, 116, 3) + 30;
  y = paint(x, fit(x, d.apoyo, "medium", 44, INNER - 40, 3, 1.32), theme.fg, M, y);
  const note = fit(x, d.nota, "strong", 42, INNER, 2, 1.2);
  const height = 440;
  const top = y + (BOTTOM - 10 - note.height - 44 - height - y) / 2 + 10;
  box(x, M, top, INNER, height, 56, theme.night);
  label(x, signature ? `Mensaje a ${signature.web}` : "Mensaje directo", "strong", 32, "#b4c3da", M + 48, top + 72);
  setFont(x, "title", 72);
  const width = x.measureText(d.palabra).width + 100;
  box(x, W - M - 44 - width, top + 124, width, 142, [46, 46, 10, 46], theme.bright);
  label(x, d.palabra, "title", 72, theme.night, W - M - 44 - width / 2, top + 221, "center");
  x.strokeStyle = theme.nightPill;
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(M + 44, top + height - 126, INNER - 88, 82, 41);
  x.stroke();
  label(x, "Escribe un mensaje…", "medium", 31, "#9fb0cc", M + 80, top + height - 74);
  paint(x, note, theme.fg, M, top + height + 40);
}

/** La firma y, si el carrusel sigue, la flecha. */
function frame(x: Ctx, theme: Theme, signature: Signature, more: boolean) {
  if (signature) label(x, signature.web, "strong", 34, theme.fg, M, H - 66);
  if (!more) return;
  const [cx, cy] = [W - M - 38, H - 78];
  box(x, cx - 38, cy - 38, 76, 76, 38, theme.button);
  x.strokeStyle = theme.arrow;
  x.lineWidth = 6;
  x.lineCap = "round";
  x.lineJoin = "round";
  x.beginPath();
  x.moveTo(cx - 16, cy);
  x.lineTo(cx + 15, cy);
  x.moveTo(cx + 2, cy - 14);
  x.lineTo(cx + 16, cy);
  x.lineTo(cx + 2, cy + 14);
  x.stroke();
}

export const drawMovil: Draw = async (x, slide, { look, turn, index, total, signature }) => {
  const theme = themeOf(PALETTES[look], turn);
  x.fillStyle = theme.bg;
  x.fillRect(0, 0, W, H);
  if (slide.tipo === "portada") await coverLayout(x, slide, theme);
  else if (slide.tipo === "pantalla") await screenLayout(x, slide, theme);
  else if (slide.tipo === "aviso") await noticeLayout(x, slide, theme);
  else if (slide.tipo === "lista") await listLayout(x, slide, theme);
  else if (slide.tipo === "comparacion") await compareLayout(x, slide, theme);
  else if (slide.tipo === "pasos") await stepsLayout(x, slide, theme);
  else closingLayout(x, slide, theme, signature);
  frame(x, theme, signature, index < total);
};
