import "server-only";
import { box, drawCover, INNER, M, paintTitle, phone, PHONE, type Draw, type Of } from "./instagram-kit";
import { drawIcon, fit, label, paint, setFont, WHITE, type Ctx } from "./linkedin-image";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W } from "./linkedin-image-input";

// Diseño «cartel» (spec 029): mayúsculas estrechas enormes, color plano, franjas de lado a lado y el móvil inclinado.

/** Donde acaba el contenido y empieza el pie. */
const END = H - 140;
const TOP = 88;

const INKS = ["#15120a", "#1d0a06"];
const LIVE = ["#ffd21f", "#ff5a36"];
const PALE = ["#fff3c4", "#ffd9cf"];
const SHADE = ["#3a342a", "#43221a"];
const BAD = ["#c42a14", "#8f1206"];

function themeOf(look: number, turn: 0 | 1 | 2) {
  const [ink, live, pale, bad] = [INKS[look], LIVE[look], PALE[look], BAD[look]];
  // `box` es la caja del destacado; `bands`, los colores de las franjas y su tinta.
  const dark = [ink, WHITE] as const;
  const bright = [live, ink] as const;
  const white = [WHITE, ink] as const;
  if (turn === 0) return { bg: live, fg: ink, box: ink, accent: live, bad, muted: pale, bands: [dark, white], strong: dark };
  if (turn === 1) return { bg: WHITE, fg: ink, box: live, accent: ink, bad, muted: pale, bands: [bright, dark], strong: bright };
  return { bg: ink, fg: WHITE, box: live, accent: ink, bad, muted: SHADE[look], bands: [bright, white], strong: bright };
}
type Theme = ReturnType<typeof themeOf>;

const upper = (text: string) => text.toLocaleUpperCase("es");

function title(x: Ctx, d: { titular: string; destacado?: string }, theme: Theme, top: number, size: number, maxLines: number) {
  const block = fit(x, upper(d.titular), "poster", size, INNER, maxLines, 0.98);
  return paintTitle(x, block, theme, d.destacado && upper(d.destacado), M, top);
}

/** Un rótulo en su caja, de esquinas rectas. */
function tag(x: Ctx, text: string, left: number, top: number, [bg, fg]: readonly [string, string], size = 40) {
  setFont(x, "posterText", size);
  const width = x.measureText(text).width + size;
  box(x, left, top, width, size * 1.5, 0, bg);
  label(x, text, "posterText", size, fg, left + size / 2, top + size * 1.08);
  return width;
}

/** Pinta con el origen en (`left`, `top`) y girado unos grados. */
async function tilted(x: Ctx, left: number, top: number, degrees: number, draw: () => void | Promise<void>) {
  x.save();
  x.translate(left, top);
  x.rotate((degrees * Math.PI) / 180);
  await draw();
  x.restore();
}

async function coverLayout(x: Ctx, d: Of<"portada">, theme: Theme) {
  let y = TOP;
  if (d.etiqueta) {
    tag(x, d.etiqueta, M, y, [theme.box, theme.accent]);
    y += 92;
  }
  y = title(x, d, theme, y, 188, 3);
  if (d.foto) {
    // La foto entra en diagonal, hasta abajo.
    x.save();
    x.beginPath();
    x.moveTo(0, y + 130);
    x.lineTo(W, y + 30);
    x.lineTo(W, H);
    x.lineTo(0, H);
    x.clip();
    await drawCover(x, d.foto, 0, y + 30, W, H - y - 30);
    x.restore();
    return;
  }
  await tilted(x, 330, y + 130, -9, () => phone(x, d.pantalla!, 0, 0, 860));
  box(x, 0, END, W, H - END, 0, theme.bg);
  tag(x, "Ejemplo", M, y + 70, theme.strong, 34);
}

/** El móvil algo inclinado y las notas en rótulos. */
async function screenLayout(x: Ctx, d: Of<"pantalla">, theme: Theme, turn: number) {
  const top = title(x, d, theme, TOP - 6, 150, 2) + 64;
  const right = turn !== 1;
  const left = right ? W - M - PHONE.width + 24 : M - 24;
  await tilted(x, left, top + (right ? 0 : 20), right ? 2.5 : -2.5, () => phone(x, d.pantalla, 0, 0, END - top - 30));
  // El pie corta el móvil en limpio, para que la firma no tape la pantalla.
  box(x, 0, END, W, H - END, 0, theme.bg);
  const notesLeft = right ? M - 36 : M + PHONE.width + 28;
  const width = 300;
  tag(x, "Ejemplo", notesLeft, top + 16, [theme.fg, theme.bg], 34);
  const notes = d.notas.map((n) => fit(x, n, "posterText", 46, width - 48, 5, 1.08));
  const gap = 34;
  const total = notes.reduce((sum, n) => sum + n.height + 48 + gap, -gap);
  let y = top + 110 + Math.max(0, (END - top - 130 - total) / 2);
  notes.forEach((n, i) => {
    const [bg, fg] = d.tono === "mal" && i === notes.length - 1 ? [theme.bad, WHITE] : theme.strong;
    box(x, notesLeft, y, width, n.height + 48, 0, bg);
    y = paint(x, n, fg, notesLeft + 24, y + 24) + 24 + gap;
  });
}

async function noticeLayout(x: Ctx, d: Of<"aviso">, theme: Theme, ink: string) {
  const top = title(x, d, theme, TOP - 6, 160, 2) + 44;
  const foot = d.pie ? fit(x, d.pie, "posterText", 48, INNER, 2, 1.1) : null;
  const end = foot ? END - foot.height - 20 : END;
  await drawCover(x, d.foto, 0, top, W, end - top);
  tag(x, "Ejemplo", M, top + 36, [WHITE, ink], 34);
  const height = 120 + d.aviso.lineas.length * 50 + 30;
  const width = INNER - 40;
  await tilted(x, M + 20, end - height - 70, -3, async () => {
    box(x, 16, 16, width, height, 0, ink);
    box(x, 0, 0, width, height, 0, WHITE);
    box(x, 0, 0, 150, height, 0, theme.strong[0] === ink ? theme.bg : theme.strong[0]);
    await drawIcon(x, d.aviso.icono, 38, height / 2 - 37, 74, ink, 2.2);
    const room = width - 150 - 76;
    let y = paint(x, fit(x, upper(d.aviso.titulo), "poster", 62, room, 1, 1.1), ink, 188, 36) + 6;
    for (const line of d.aviso.lineas) y = paint(x, fit(x, line, "posterText", 42, room, 1, 1.19), "#4a463c", 188, y);
  });
  if (foot) paint(x, foot, theme.fg, M, end + 28);
}

/** Reparte franjas de lado a lado entre el titular y el pie. */
function bandsFrom(from: number, count: number, max: number) {
  const height = Math.min(max, (END - from) / count);
  return { height, top: (i: number) => END - height * (count - i) };
}

/** Texto en mayúsculas y detalle, centrados en la altura. */
function bandText(x: Ctx, d: { texto: string; detalle?: string }, left: number, top: number, room: number, height: number, fg: string, size: number) {
  const text = fit(x, upper(d.texto), "poster", size, room, height > 240 ? 2 : 1, 0.98);
  const detail = d.detalle ? fit(x, d.detalle, "posterText", 40, room, height > 250 && text.lines.length === 1 ? 2 : 1, 1.12) : null;
  const end = paint(x, text, fg, left, top + (height - text.height - (detail ? detail.height + 8 : 0)) / 2);
  if (detail) paint(x, detail, fg, left, end + 8);
}

async function listLayout(x: Ctx, d: Of<"lista">, theme: Theme) {
  const from = title(x, d, theme, TOP - 6, 160, 3) + 50;
  const bands = bandsFrom(from, d.filas.length, 280);
  for (const [i, row] of d.filas.entries()) {
    const [bg, fg] = theme.bands[i % 2];
    box(x, 0, bands.top(i), W, bands.height + 1, 0, bg);
    await drawIcon(x, row.icono, W - M - 104, bands.top(i) + bands.height / 2 - 52, 104, fg, 1.9);
    bandText(x, row, M, bands.top(i), INNER - 150, bands.height, fg, 84);
  }
}

/** Dos mitades, una encima de otra: cómo está hoy y cómo quedaría. */
async function compareLayout(x: Ctx, d: Of<"comparacion">, theme: Theme) {
  const from = title(x, d, theme, TOP - 6, 150, 2) + 46;
  const sides = [
    { ...d.antes, colors: [theme.muted, theme.fg] as const, icon: "x" as const },
    { ...d.despues, colors: theme.strong, icon: "check" as const },
  ];
  const height = (END - from) / 2;
  for (const [i, side] of sides.entries()) {
    const top = from + i * height;
    const [bg, fg] = side.colors;
    box(x, 0, top, W, height + 1, 0, bg);
    const head = paint(x, fit(x, upper(side.etiqueta), "poster", 78, INNER, 1, 1), fg, M, top + 30) + 16;
    const step = (top + height - 24 - head) / side.puntos.length;
    for (const [j, p] of side.puntos.entries()) {
      const text = fit(x, p, "posterText", 46, INNER - 72, step > 110 ? 2 : 1, 1.06);
      const middle = head + (j + 0.5) * step;
      await drawIcon(x, side.icon, M - 4, middle - 24, 48, fg, 3.6);
      paint(x, text, fg, M + 72, middle - text.height / 2);
    }
  }
}

/** Una escalera: cada paso empieza más a la derecha y llega hasta el borde. */
async function stepsLayout(x: Ctx, d: Of<"pasos">, theme: Theme) {
  const from = title(x, d, theme, TOP - 6, 160, 3) + 50;
  const gap = 18;
  const count = d.pasos.length;
  const height = Math.min(280, (END - from - gap * (count - 1)) / count);
  for (const [i, step] of d.pasos.entries()) {
    const top = END - (count - i) * height - (count - 1 - i) * gap;
    const left = i * 62;
    const [bg, fg] = i === count - 1 ? theme.bands[1] : theme.bands[0];
    box(x, left, top, W - left, height, 0, bg);
    label(x, String(i + 1), "poster", 190, fg, left + 84, top + height / 2 + 68, "center");
    let room = W - left - 160 - 48;
    if (step.foto) {
      await drawCover(x, step.foto, W - 250, top, 250, height);
      room -= 230;
    } else if (step.muestra) {
      const sample = fit(x, step.muestra, "posterText", 38, 180, 3, 1.08);
      setFont(x, "posterText", sample.size);
      const width = Math.max(...sample.lines.map((l) => x.measureText(l).width)) + 40;
      box(x, W - 48 - width, top + height / 2 - sample.height / 2 - 20, width, sample.height + 40, 0, fg);
      paint(x, sample, bg, W - 48 - width + 20, top + height / 2 - sample.height / 2);
      room -= width + 32;
    }
    bandText(x, step, left + 160, top, room, height, fg, 66);
  }
}

function closingLayout(x: Ctx, d: Of<"cierre">, theme: Theme) {
  const note = fit(x, d.nota, "posterText", 50, INNER, 2, 1.12);
  const word = fit(x, upper(d.palabra), "poster", 330, INNER, 1, 0.9);
  const height = word.height + 150;
  const top = END - note.height - 30 - height;
  // El titular y el apoyo, en lo que queda por encima de la franja.
  const support = fit(x, d.apoyo, "posterText", 50, INNER, 2, 1.14);
  let size = 180;
  while (size > 90 && fit(x, upper(d.titular), "poster", size, INNER, 3, 0.98).height > top - TOP - support.height - 70) size -= 4;
  paint(x, support, theme.fg, M, title(x, d, theme, TOP - 6, size, 3) + 30);
  const [bg, fg] = theme.strong;
  box(x, 0, top, W, height, 0, bg);
  label(x, "Mándame un mensaje directo:", "posterText", 48, fg, M, top + 76);
  paint(x, word, fg, M, top + 106);
  paint(x, note, theme.fg, M, top + height + 34);
}

/** La firma y la flecha; en la portada de foto, la firma va en una caja porque cae encima. */
function foot(x: Ctx, theme: Theme, web: string | undefined, more: boolean, over: boolean) {
  if (web) {
    if (over) tag(x, web, M, H - 104, [theme.box, theme.accent], 40);
    else label(x, web, "posterText", 44, theme.fg, M, H - 56);
  }
  if (!more) return;
  const [left, top] = [W - M - 130, H - 104];
  box(x, left, top, 130, 60, 0, theme.box);
  x.strokeStyle = theme.accent;
  x.lineWidth = 7;
  x.beginPath();
  x.moveTo(left + 28, top + 30);
  x.lineTo(left + 98, top + 30);
  x.moveTo(left + 80, top + 12);
  x.lineTo(left + 99, top + 30);
  x.lineTo(left + 80, top + 48);
  x.stroke();
}

export const drawCartel: Draw = async (x, slide, { look, turn, index, total, signature }) => {
  const theme = themeOf(look, turn);
  box(x, 0, 0, W, H, 0, theme.bg);
  if (slide.tipo === "portada") await coverLayout(x, slide, theme);
  else if (slide.tipo === "pantalla") await screenLayout(x, slide, theme, turn);
  else if (slide.tipo === "aviso") await noticeLayout(x, slide, theme, INKS[look]);
  else if (slide.tipo === "lista") await listLayout(x, slide, theme);
  else if (slide.tipo === "comparacion") await compareLayout(x, slide, theme);
  else if (slide.tipo === "pasos") await stepsLayout(x, slide, theme);
  else closingLayout(x, slide, theme);
  foot(x, theme, signature?.web, index < total, slide.tipo === "portada" && Boolean(slide.foto));
};
