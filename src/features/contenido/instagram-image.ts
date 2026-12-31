import "server-only";
import type { Image } from "@napi-rs/canvas";
import type { Screen, SlideInput } from "./instagram-input";
import { drawIcon, fit, label, loadPhoto, newCanvas, NIGHT, paint, setFont, TONE, toJpeg, WHITE, type Block, type Ctx, type Signature } from "./linkedin-image";
import { IMAGE_HEIGHT as H, IMAGE_WIDTH as W, type PhotoName } from "./linkedin-image-input";

// Imágenes de Instagram (spec 027): el producto a la vista en un móvil, titulares grandes y tres fondos que se alternan.
// Claude pone el contenido; el fondo, el lado del móvil, la firma y la flecha los decide el lugar que ocupa cada una.

const M = 84;
const INNER = W - 2 * M;
/** Donde acaba el contenido y empieza la firma. */
const BOTTOM = 1190;
const INK = "#12203a";
const GREY = "#56647c";

type Theme = { bg: string; fg: string; soft: string; accent: string; bad: string; card: string; cardFg: string; cardSoft: string; chip: string; chipFg: string; button: string; arrow: string };
const THEMES = {
  noche: { bg: NIGHT, fg: WHITE, soft: "#c3d0e4", accent: "#4fc3ff", bad: "#ff9d8f", card: "#14294a", cardFg: WHITE, cardSoft: "#b4c3da", chip: WHITE, chipFg: NIGHT, button: "#4fc3ff", arrow: NIGHT },
  claro: { bg: "#eef4fb", fg: NIGHT, soft: "#41516b", accent: "#0b7fd0", bad: "#d3382a", card: WHITE, cardFg: NIGHT, cardSoft: GREY, chip: NIGHT, chipFg: WHITE, button: "#4fc3ff", arrow: NIGHT },
  celeste: { bg: "#4fc3ff", fg: NIGHT, soft: "#0c2a4d", accent: "#0a3f94", bad: "#8a1509", card: WHITE, cardFg: NIGHT, cardSoft: GREY, chip: NIGHT, chipFg: WHITE, button: NIGHT, arrow: "#4fc3ff" },
} satisfies Record<string, Theme>;
export type ThemeName = keyof typeof THEMES;

/** El fondo de cada diapositiva: noche, claro y celeste por turnos; el cierre siempre celeste y nunca dos iguales seguidos. */
export function slideTheme(index: number, total: number): ThemeName {
  if (total > 1 && index === total) return "celeste";
  const turn = (["noche", "claro", "celeste"] as const)[(index - 1) % 3];
  return turn === "celeste" && index === total - 1 ? "noche" : turn;
}

const STATE = { bien: "#12804a", mal: "#c8321f", normal: GREY };
const STATE_DARK = { bien: "#9fe6b0", mal: "#ff9d8f", normal: "#b4c3da" };
const WEB = {
  azul: { main: "#0b63c7", bg: "#f5f9ff" },
  rosa: { main: "#c2185b", bg: "#fff7f4" },
  verde: { main: "#1f7a4d", bg: "#f6fbf7" },
  naranja: { main: "#bd480c", bg: "#fff9f3" },
  negro: { main: "#1b1b1f", bg: "#ffffff" },
};
/** Fotos cuyo motivo no está en el centro: a qué altura mirar (0 arriba, 1 abajo). */
const FOCUS: Partial<Record<PhotoName, number>> = { tarta: 0.78 };

function box(x: Ctx, left: number, top: number, width: number, height: number, radius: number | number[], color: string) {
  x.fillStyle = color;
  x.beginPath();
  x.roundRect(left, top, width, height, radius);
  x.fill();
}

/** La foto llenando el hueco, recortada con esquinas redondas. */
function cover(x: Ctx, image: Image, name: PhotoName, left: number, top: number, width: number, height: number, radius = 0) {
  const scale = Math.max(width / image.width, height / image.height);
  const [w, h] = [image.width * scale, image.height * scale];
  x.save();
  x.beginPath();
  x.roundRect(left, top, width, height, radius);
  x.clip();
  x.drawImage(image, left + (width - w) / 2, top + (height - h) * (FOCUS[name] ?? 0.5), w, h);
  x.restore();
}
const drawCover = async (x: Ctx, name: PhotoName, left: number, top: number, width: number, height: number, radius = 0) => cover(x, await loadPhoto(name), name, left, top, width, height, radius);

/** Velo de `color` que va de una opacidad a otra. */
function veil(x: Ctx, color: string, top: number, height: number, stops: Array<[number, number]>) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const gradient = x.createLinearGradient(0, top, 0, top + height);
  for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(${r},${g},${b},${alpha})`);
  x.fillStyle = gradient;
  x.fillRect(0, top, W, height);
}

/** Pastilla con texto; devuelve su ancho. */
function chip(x: Ctx, text: string, left: number, top: number, bg: string, fg: string, size = 28) {
  setFont(x, "strong", size);
  const width = x.measureText(text).width + size * 1.5;
  box(x, left, top, width, size * 1.9, size, bg);
  label(x, text, "strong", size, fg, left + width / 2, top + size * 1.3, "center");
  return width;
}

const plain = (text: string) => text.replace(/\u00a0/g, " ");

/** El titular con su parte destacada en color. Devuelve dónde acaba. */
function headline(x: Ctx, d: { titular: string; destacado?: string }, theme: Theme, top: number, size: number, maxLines: number, bottom = false) {
  // Letra apretada, como en un titular impreso; el ancho se mide ya apretado.
  x.letterSpacing = `${-0.03 * size}px`;
  const block = fit(x, d.titular, "title", size, INNER, maxLines, 1.06);
  const start = bottom ? top - block.height : top;
  paint(x, block, theme.fg, M, start);
  if (d.destacado) paintHighlight(x, block, plain(d.destacado), theme.accent, start);
  x.letterSpacing = "0px";
  return start + block.height;
}

/** Repinta en color el trozo destacado, aunque quede partido entre dos líneas. */
function paintHighlight(x: Ctx, block: Block, highlight: string, color: string, top: number) {
  const from = plain(block.lines.join(" ")).indexOf(highlight);
  if (from < 0) return;
  const to = from + highlight.length;
  let offset = 0;
  const step = block.size * block.leading;
  setFont(x, block.font, block.size);
  x.fillStyle = color;
  block.lines.forEach((line, i) => {
    const [a, b] = [Math.max(0, from - offset), Math.min(line.length, to - offset)];
    if (b > a) x.fillText(line.slice(a, b), M + x.measureText(line.slice(0, a)).width, top + i * step + step / 2 + block.size * 0.35);
    offset += line.length + 1;
  });
}

// ---- El móvil ----

const PHONE = { width: 600, height: 1240, frame: 18 };
const SCREEN = PHONE.width - PHONE.frame * 2;
const PAD = 28;

/** Un móvil con su pantalla. `room`: cuánta pantalla queda a la vista antes de que la imagen se corte. */
async function phone(x: Ctx, screen: Screen, left: number, top: number, room: number) {
  x.save();
  x.shadowColor = "rgba(4,16,38,0.4)";
  x.shadowBlur = 100;
  x.shadowOffsetY = 46;
  box(x, left, top, PHONE.width, PHONE.height, 84, "#0a0e17");
  x.restore();
  x.strokeStyle = "#39455c";
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(left + 1.5, top + 1.5, PHONE.width - 3, PHONE.height - 3, 82);
  x.stroke();

  x.save();
  x.beginPath();
  x.roundRect(left + PHONE.frame, top + PHONE.frame, SCREEN, PHONE.height - PHONE.frame * 2, 68);
  x.clip();
  x.translate(left + PHONE.frame, top + PHONE.frame);
  const dark = await paintScreen(x, screen, room - PHONE.frame);
  // Barra de estado y cámara.
  const status = dark ? WHITE : INK;
  label(x, screen.hora, "strong", 27, status, 48, 54);
  x.strokeStyle = status;
  x.lineWidth = 2.5;
  x.beginPath();
  x.roundRect(SCREEN - 98, 33, 44, 22, 7);
  x.stroke();
  box(x, SCREEN - 94, 37, 30, 14, 4, status);
  box(x, SCREEN / 2 - 75, 18, 150, 42, 21, "#0a0e17");
  x.restore();
}

/** Pinta la pantalla con el origen en su esquina. Devuelve si la barra de estado va en blanco. */
async function paintScreen(x: Ctx, s: Screen, room: number): Promise<boolean> {
  const fill = (color: string) => {
    x.fillStyle = color;
    x.fillRect(0, 0, SCREEN, PHONE.height);
  };
  const wide = SCREEN - PAD * 2;
  switch (s.vista) {
    case "busqueda": {
      fill("#0f1b30");
      box(x, PAD, 108, wide, 88, 44, WHITE);
      await drawIcon(x, "search", PAD + 26, 134, 36, GREY, 2.6);
      paint(x, fit(x, s.consulta, "strong", 32, wide - 110, 1), INK, PAD + 80, 134);
      s.resultados.forEach((r, i) => {
        const top = 226 + i * 148;
        box(x, PAD, top, wide, 128, 28, "#1b2a45");
        paint(x, fit(x, r.nombre, "strong", 34, wide - 56, 1), WHITE, PAD + 28, top + 24);
        paint(x, fit(x, r.detalle, "medium", 27, wide - 56, 1), STATE_DARK[r.estado], PAD + 28, top + 70);
      });
      return true;
    }
    case "ficha": {
      fill(WHITE);
      const photo = Math.min(270, room - 200 - s.faltan.length * 124);
      x.save();
      x.beginPath();
      x.rect(0, 76, SCREEN, photo);
      x.clip();
      x.fillStyle = "#eceff5";
      x.fillRect(0, 76, SCREEN, photo);
      x.strokeStyle = "#e1e6ef";
      x.lineWidth = 22;
      for (let at = -photo; at < SCREEN; at += 62) {
        x.beginPath();
        x.moveTo(at, 76 + photo);
        x.lineTo(at + photo, 76);
        x.stroke();
      }
      x.restore();
      label(x, "Sin fotos", "strong", 30, GREY, SCREEN / 2, 86 + photo / 2, "center");
      paint(x, fit(x, s.negocio, "title", 44, wide, 1), INK, PAD, 76 + photo + 28);
      s.faltan.forEach((name, i) => {
        const top = 76 + photo + 106 + i * 124;
        box(x, PAD, top, wide, 108, 26, "#f0f3f8");
        label(x, name, "strong", 31, INK, PAD + 26, top + 46);
        label(x, "No disponible", "medium", 26, STATE.mal, PAD + 26, top + 82);
      });
      return false;
    }
    case "web": {
      const color = WEB[s.color];
      fill(color.bg);
      const photo = Math.min(430, room * 0.5);
      await drawCover(x, s.foto, 0, 0, SCREEN, photo);
      const shade = x.createLinearGradient(0, 0, 0, 130);
      shade.addColorStop(0, "rgba(6,20,42,0.6)");
      shade.addColorStop(1, "rgba(6,20,42,0)");
      x.fillStyle = shade;
      x.fillRect(0, 0, SCREEN, 130);
      let y = paint(x, fit(x, s.titulo, "title", 44, wide, 2, 1.1), INK, PAD, photo + 26);
      y = paint(x, fit(x, s.detalle, "medium", 28, wide, 2, 1.28), GREY, PAD, y + 8) + 22;
      box(x, PAD, y, wide, 88, 44, color.main);
      const button = fit(x, s.boton, "strong", 33, wide - 60, 1);
      label(x, s.boton, "strong", button.size, WHITE, SCREEN / 2, y + 44 + button.size * 0.35, "center");
      y += 112;
      const each = (wide - 16 * (s.fotos.length - 1)) / s.fotos.length;
      for (const [i, name] of s.fotos.entries()) await drawCover(x, name, PAD + i * (each + 16), y, each, 220, 24);
      return true;
    }
    case "chat": {
      fill("#eef1f6");
      box(x, 0, 0, SCREEN, 168, 0, WHITE);
      box(x, PAD, 92, 60, 60, 30, "#d9ecfb");
      await drawIcon(x, "message-circle", PAD + 14, 106, 32, "#0b63b5", 2.4);
      paint(x, fit(x, s.negocio, "strong", 32, wide - 80, 1), INK, PAD + 78, 104);
      const layout = (size: number) => s.mensajes.map((m) => ({ ...m, block: fit(x, m.texto, "medium", size, SCREEN * 0.74 - 48, 6, 1.26) }));
      const total = (all: ReturnType<typeof layout>) => all.reduce((sum, b) => sum + b.block.height + 40 + 16, -16);
      let size = 32;
      let bubbles = layout(size);
      while (total(bubbles) > room - 168 - 48 && size > 24) bubbles = layout((size -= 1));
      let y = 192;
      for (const b of bubbles) {
        setFont(x, "medium", b.block.size);
        const width = Math.max(...b.block.lines.map((l) => x.measureText(l).width)) + 48;
        const mine = b.de === "asistente";
        const left = mine ? SCREEN - 22 - width : 22;
        box(x, left, y, width, b.block.height + 40, mine ? [26, 26, 6, 26] : [26, 26, 26, 6], mine ? "#4fc3ff" : WHITE);
        y = paint(x, b.block, mine ? NIGHT : INK, left + 24, y + 20) + 36;
      }
      return false;
    }
    case "panel": {
      fill("#f4f7fb");
      paint(x, fit(x, s.titulo, "title", 42, wide, 1), INK, PAD, 104);
      const step = Math.min(168, (room - 190) / s.filas.length);
      s.filas.forEach((row, i) => {
        const top = 176 + i * step;
        const height = step - 16;
        box(x, PAD, top, wide, height, 26, WHITE);
        let value = 0;
        if (row.valor) {
          setFont(x, "strong", 30);
          value = x.measureText(row.valor).width + 24;
          label(x, row.valor, "strong", 30, STATE[row.estado], PAD + wide - 26, top + height / 2 + 11, "right");
        }
        const text = fit(x, row.texto, "strong", 32, wide - 52 - value, 1);
        const detail = row.detalle ? fit(x, row.detalle, "medium", 26, wide - 52 - value, 1) : null;
        const end = paint(x, text, INK, PAD + 26, top + (height - text.height - (detail?.height ?? 0)) / 2);
        if (detail) paint(x, detail, row.valor ? GREY : STATE[row.estado], PAD + 26, end);
      });
      return false;
    }
  }
}

// ---- Las diapositivas ----

type Of<T extends SlideInput["tipo"]> = Extract<SlideInput, { tipo: T }>;

async function coverLayout(x: Ctx, d: Of<"portada">, theme: Theme) {
  if (d.foto) {
    // Portada de foto: la imagen manda y se funde en el fondo, con el titular abajo.
    await drawCover(x, d.foto, 0, 0, W, 1000);
    veil(x, theme.bg, 0, 1000, [[0, 0.1], [0.45, 0.08], [0.8, 0.86], [0.98, 1], [1, 1]]);
    const end = 1150;
    headline(x, d, theme, end, 124, 4, true);
    if (d.etiqueta) chip(x, d.etiqueta, M, M, theme.accent, NIGHT, 30);
    return;
  }
  let y = M;
  if (d.etiqueta) {
    chip(x, d.etiqueta, M, y, theme.accent, NIGHT, 30);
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
  const phoneLeft = theme === THEMES.claro ? M : W - M - PHONE.width;
  const notesLeft = theme === THEMES.claro ? M + PHONE.width + 40 : M;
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
  box(x, M + 68, middle - 54, 108, 108, 30, "#d9ecfb");
  await drawIcon(x, d.aviso.icono, M + 94, middle - 28, 56, "#0b63b5", 2.3);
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
    box(x, M + 40, top + (grid.height - size) / 2, size, size, 30, theme === THEMES.noche ? "#4fc3ff" : "#d9ecfb");
    await drawIcon(x, row.icono, M + 66, top + grid.height / 2 - 26, 52, theme === THEMES.noche ? NIGHT : "#0b63b5", 2.3);
    cardText(x, row, M + 180, top, INNER - 220, grid.height, theme.cardFg, theme.cardSoft);
  }
}

/** Dos columnas: cómo está hoy y cómo quedaría. */
async function compareLayout(x: Ctx, d: Of<"comparacion">, theme: Theme) {
  const from = headline(x, d, theme, M - 6, 92, 3) + 52;
  const night = theme === THEMES.noche;
  const width = (INNER - 28) / 2;
  const sides = [
    { ...d.antes, bg: night ? "#14294a" : theme === THEMES.celeste ? "#a9e0ff" : "#dce5f0", fg: night ? "#c3d0e4" : "#33435c", icon: "x" as const, mark: night ? "#ff9d8f" : "#b52a1a" },
    { ...d.despues, bg: night ? "#4fc3ff" : NIGHT, fg: night ? NIGHT : WHITE, icon: "check" as const, mark: night ? NIGHT : "#4fc3ff" },
  ];
  // El mismo tamaño de letra en las dos columnas, también en sus títulos.
  const points = sides.map((s) => s.puntos.map((p) => fit(x, p, "medium", 38, width - 80, 5, 1.22)));
  const size = Math.min(...points.flat().map((p) => p.size));
  const name = Math.min(...sides.map((s) => fit(x, s.etiqueta, "title", 48, width - 80, 1).size));
  const rows = Math.max(d.antes.puntos.length, d.despues.puntos.length);
  const height = Math.min(BOTTOM - from, 170 + rows * 236);
  const top = from + (BOTTOM - from - height) / 2;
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
    const night = theme === THEMES.noche;
    const [bg, fg, soft] = last ? (night ? ["#4fc3ff", NIGHT, "#0c2a4d"] : [NIGHT, WHITE, "#b4c3da"]) : [theme.card, theme.cardFg, theme.cardSoft];
    box(x, M, top, INNER, grid.height, 40, bg);
    label(x, String(i + 1), "title", 76, last ? fg : theme === THEMES.celeste ? "#0b7fd0" : theme.accent, M + 72, top + grid.height / 2 + 27, "center");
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
      const [pill, ink] = last ? (night ? [NIGHT, WHITE] : ["#4fc3ff", NIGHT]) : night ? ["#24406b", WHITE] : ["#d9ecfb", NIGHT];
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
  box(x, M, top, INNER, height, 56, NIGHT);
  label(x, signature ? `Mensaje a ${signature.web}` : "Mensaje directo", "strong", 32, "#b4c3da", M + 48, top + 72);
  setFont(x, "title", 72);
  const width = x.measureText(d.palabra).width + 100;
  box(x, W - M - 44 - width, top + 124, width, 142, [46, 46, 10, 46], TONE.celeste);
  label(x, d.palabra, "title", 72, NIGHT, W - M - 44 - width / 2, top + 221, "center");
  x.strokeStyle = "#34486b";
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

/** Dibuja una diapositiva en 1080×1350 (4:5, el alto máximo que admite la API) y la devuelve en JPEG. */
export async function drawSlide(slide: SlideInput, signature: Signature, index = 1, total = 1): Promise<Buffer> {
  const { canvas, x } = newCanvas();
  const theme: Theme = THEMES[slideTheme(index, total)];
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
  return toJpeg(canvas);
}
