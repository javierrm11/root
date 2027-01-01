import "server-only";
import type { Image } from "@napi-rs/canvas";
import type { Screen, SlideInput } from "./instagram-input";
import { drawIcon, fit, label, loadPhoto, NIGHT, paint, setFont, WHITE, type Block, type Ctx, type Signature } from "./linkedin-image";
import { IMAGE_WIDTH as W, type PhotoName } from "./linkedin-image-input";

// Lo común a los diseños de Instagram (specs 027 y 029): ayudas de dibujo y el móvil con sus pantallas de ejemplo.

/** Margen de los lados. */
export const M = 84;
export const INNER = W - 2 * M;
export const INK = "#12203a";
export const GREY = "#56647c";

export type Of<T extends SlideInput["tipo"]> = Extract<SlideInput, { tipo: T }>;
/** Lo que sabe cada diseño de la diapositiva que dibuja: sus colores (`look`), su fondo (`turn`), su sitio y la firma. */
export type Place = { look: number; turn: 0 | 1 | 2; index: number; total: number; signature: Signature };
export type Draw = (x: Ctx, slide: SlideInput, place: Place) => Promise<void>;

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

export function box(x: Ctx, left: number, top: number, width: number, height: number, radius: number | number[], color: string) {
  x.fillStyle = color;
  x.beginPath();
  x.roundRect(left, top, width, height, radius);
  x.fill();
}

/** La foto llenando el hueco, recortada con esquinas redondas. */
export function cover(x: Ctx, image: Image, name: PhotoName, left: number, top: number, width: number, height: number, radius = 0) {
  const scale = Math.max(width / image.width, height / image.height);
  const [w, h] = [image.width * scale, image.height * scale];
  x.save();
  x.beginPath();
  x.roundRect(left, top, width, height, radius);
  x.clip();
  x.drawImage(image, left + (width - w) / 2, top + (height - h) * (FOCUS[name] ?? 0.5), w, h);
  x.restore();
}
export const drawCover = async (x: Ctx, name: PhotoName, left: number, top: number, width: number, height: number, radius = 0) => cover(x, await loadPhoto(name), name, left, top, width, height, radius);

/** Velo de `color` que va de una opacidad a otra. */
export function veil(x: Ctx, color: string, top: number, height: number, stops: Array<[number, number]>) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const gradient = x.createLinearGradient(0, top, 0, top + height);
  for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(${r},${g},${b},${alpha})`);
  x.fillStyle = gradient;
  x.fillRect(0, top, W, height);
}

/** Pastilla con texto; devuelve su ancho. */
export function chip(x: Ctx, text: string, left: number, top: number, bg: string, fg: string, size = 28) {
  setFont(x, "strong", size);
  const width = x.measureText(text).width + size * 1.5;
  box(x, left, top, width, size * 1.9, size, bg);
  label(x, text, "strong", size, fg, left + width / 2, top + size * 1.3, "center");
  return width;
}

const plain = (text: string) => text.replace(/\u00a0/g, " ");

/** Un titular ya medido, con su parte destacada en otro color (`box`: además, sobre una caja). Devuelve dónde acaba. */
export function paintTitle(x: Ctx, block: Block, colors: { fg: string; accent: string; box?: string }, destacado: string | undefined, left: number, top: number) {
  const from = destacado ? plain(block.lines.join(" ")).indexOf(plain(destacado)) : -1;
  if (from < 0) return paint(x, block, colors.fg, left, top);
  const to = from + destacado!.length;
  const step = block.size * block.leading;
  // La caja asoma por los lados: el texto de al lado se aparta lo mismo para no quedar pegado.
  const pad = colors.box ? block.size * 0.09 : 0;
  let offset = 0;
  setFont(x, block.font, block.size);
  x.textAlign = "left";
  x.textBaseline = "alphabetic";
  x.letterSpacing = `${(block.track ?? 0) * block.size}px`;
  // El trozo destacado puede quedar partido entre dos líneas.
  const lines = block.lines.map((line, i) => {
    const [a, b] = [Math.max(0, from - offset), Math.min(line.length, to - offset)];
    offset += line.length + 1;
    const middle = top + i * step + step / 2;
    if (b <= a) return { middle, before: line, marked: "", after: "", start: left, end: left };
    const start = left + x.measureText(line.slice(0, a)).width + (a > 0 ? pad : 0);
    return { middle, before: line.slice(0, a), marked: line.slice(a, b), after: line.slice(b), start, end: start + x.measureText(line.slice(a, b)).width + pad };
  });
  // Primero las cajas (ocupan toda la línea, con sus tildes y letras que bajan) y encima las letras.
  if (colors.box) for (const l of lines) if (l.marked) box(x, l.start - pad, l.middle - step * 0.48, l.end - l.start + pad, step, 0, colors.box);
  for (const l of lines) {
    const baseline = l.middle + block.size * 0.35;
    x.fillStyle = colors.fg;
    x.fillText(l.before, left, baseline);
    x.fillText(l.after, l.end, baseline);
    x.fillStyle = colors.accent;
    x.fillText(l.marked, l.start, baseline);
  }
  x.letterSpacing = "0px";
  return top + block.height;
}

// ---- El móvil ----

export const PHONE = { width: 600, height: 1240, frame: 18 };
const SCREEN = PHONE.width - PHONE.frame * 2;
const PAD = 28;

/** Un móvil con su pantalla. `room`: cuánta pantalla queda a la vista antes de que la imagen se corte. */
export async function phone(x: Ctx, screen: Screen, left: number, top: number, room: number) {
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
      const layout = (size: number, share: number) => s.mensajes.map((m) => ({ ...m, block: fit(x, m.texto, "medium", size, SCREEN * share - 48, 6, 1.26) }));
      const total = (all: ReturnType<typeof layout>) => all.reduce((sum, b) => sum + b.block.height + 40 + 16, -16);
      // Primero encoge la letra; si la conversación sigue sin caber, ensancha los mensajes.
      let size = 32;
      let bubbles = layout(size, 0.74);
      while (total(bubbles) > room - 168 - 48 && size > 25) bubbles = layout((size -= 1), 0.74);
      if (total(bubbles) > room - 168 - 48) for (size = 29; size > 22; size -= 1) if (total((bubbles = layout(size, 0.9))) <= room - 168 - 48) break;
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
