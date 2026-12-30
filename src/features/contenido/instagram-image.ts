import "server-only";
import type { SalesSlide, SlideInput } from "./instagram-input";
import { BOTTOM, centered, fit, heading, INNER, label, MARGIN, newCanvas, NIGHT, background, paint, paintLayout, sign, SMOKE, TONE, toJpeg, WHITE, drawIcon, type Ctx, type Signature } from "./linkedin-image";
import { IMAGE_WIDTH as W } from "./linkedin-image-input";

// Imágenes de Instagram (spec 026): la plantilla de LinkedIn (spec 024) más tres diapositivas para vender y el número
// de cada una en los carruseles.

type Of<T extends SalesSlide["tipo"]> = Extract<SalesSlide, { tipo: T }>;

/** Conversación de ejemplo: el cliente a la izquierda y el asistente a la derecha. */
async function chatLayout(x: Ctx, d: Of<"chat">) {
  background(x);
  const from = heading(x, d.titular, undefined) + 34;
  // Cabecera del chat, con el rótulo de que es un ejemplo siempre a la vista.
  x.fillStyle = "rgba(79,195,255,0.16)";
  x.beginPath();
  x.arc(MARGIN + 34, from + 34, 34, 0, Math.PI * 2);
  x.fill();
  await drawIcon(x, "message-circle", MARGIN + 16, from + 16, 36, TONE.celeste, 2.2);
  label(x, d.negocio, "strong", 34, WHITE, MARGIN + 88, from + 46);
  label(x, "Ejemplo", "medium", 28, SMOKE, W - MARGIN, from + 44, "right");

  const widest = INNER * 0.78;
  const room = BOTTOM - from - 100;
  // El mayor tamaño de letra con el que caben todos los mensajes.
  const layout = (size: number) =>
    d.mensajes.map((m) => {
      const block = fit(x, m.texto, "medium", size, widest - 64, 6, 1.32);
      const width = Math.max(...block.lines.map((l) => x.measureText(l).width));
      return { ...m, block, width: Math.max(width, m.hora ? 90 : 0) + 64, height: block.height + 44 + (m.hora ? 30 : 0) };
    });
  let size = 40;
  let bubbles = layout(size);
  const total = () => bubbles.reduce((sum, b) => sum + b.height + 20, -20);
  while (total() > room && size > 24) bubbles = layout((size -= 2));

  let y = from + 100 + Math.max(0, (room - total()) / 2);
  for (const b of bubbles) {
    const mine = b.de === "asistente";
    const left = mine ? W - MARGIN - b.width : MARGIN;
    x.fillStyle = mine ? TONE.celeste : "#17325a";
    x.beginPath();
    x.roundRect(left, y, b.width, b.height, mine ? [30, 30, 8, 30] : [30, 30, 30, 8]);
    x.fill();
    paint(x, b.block, mine ? NIGHT : WHITE, left + 32, y + 22);
    if (b.hora) label(x, b.hora, "medium", 24, mine ? "#0b3a5c" : SMOKE, left + b.width - 28, y + b.height - 18, "right");
    y += b.height + 20;
  }
}

function stepsLayout(x: Ctx, d: Of<"pasos">) {
  background(x);
  const from = heading(x, d.titular, undefined) + 30;
  const step = Math.min(d.pasos.some((p) => p.detalle) ? 230 : 170, (BOTTOM - from) / d.pasos.length);
  const radius = 46;
  const top = from + (BOTTOM - from - step * d.pasos.length) / 2;
  d.pasos.forEach((p, i) => {
    const middle = top + i * step + step / 2;
    if (i < d.pasos.length - 1) {
      x.fillStyle = "rgba(79,195,255,0.35)";
      x.fillRect(MARGIN + radius - 2, middle + radius + 10, 4, step - radius * 2 - 20);
    }
    x.fillStyle = TONE.celeste;
    x.beginPath();
    x.arc(MARGIN + radius, middle, radius, 0, Math.PI * 2);
    x.fill();
    label(x, String(i + 1), "title", 46, NIGHT, MARGIN + radius, middle + 16, "center");
    const left = MARGIN + radius * 2 + 36;
    const room = INNER - radius * 2 - 36;
    const text = fit(x, p.texto, "strong", 44, room, 2, 1.18);
    const detail = p.detalle ? fit(x, p.detalle, "text", 34, room, 2, 1.28) : null;
    const end = paint(x, text, WHITE, left, middle - (text.height + (detail ? detail.height + 6 : 0)) / 2);
    if (detail) paint(x, detail, SMOKE, left, end + 6);
  });
}

/** El cierre: la oferta, lo que incluye y el botón con lo que hay que escribir. */
async function closingLayout(x: Ctx, d: Of<"cierre">) {
  background(x);
  const title = fit(x, d.titular, "title", 116, INNER, 3, 1.08);
  const points = d.puntos.map((p) => fit(x, p, "medium", 42, INNER - 78, 2, 1.24));
  const pointsHeight = points.reduce((sum, p) => sum + p.height + 30, -30);
  const pill = 124;
  let y = centered(60, title.height + 48 + pointsHeight + 64 + pill + 64);
  y = paint(x, title, WHITE, MARGIN, y) + 48;
  for (const point of points) {
    await drawIcon(x, "circle-check", MARGIN, y + 2, 50, TONE.verde, 2.2);
    y = paint(x, point, WHITE, MARGIN + 78, y) + 30;
  }
  y += 34;
  x.fillStyle = TONE.celeste;
  x.beginPath();
  x.roundRect(MARGIN, y, INNER, pill, pill / 2);
  x.fill();
  const action = fit(x, d.accion, "title", 52, INNER - 200, 1);
  await drawIcon(x, "send", MARGIN + 54, y + pill / 2 - 24, 48, NIGHT, 2.4);
  label(x, d.accion, "title", action.size, NIGHT, W / 2 + 30, y + pill / 2 + action.size * 0.35, "center");
  label(x, d.nota, "text", 34, SMOKE, W / 2, y + pill + 52, "center");
}

/** «2/6», arriba a la derecha. */
function counter(x: Ctx, index: number, total: number) {
  const text = `${index}/${total}`;
  x.fillStyle = "rgba(6,20,42,0.55)";
  x.beginPath();
  x.roundRect(W - MARGIN - 86, 28, 86, 48, 24);
  x.fill();
  label(x, text, "strong", 28, WHITE, W - MARGIN - 43, 62, "center");
}

/** Dibuja una diapositiva en 1080×1350 (4:5, el alto máximo que admite la API) y la devuelve en JPEG. */
export async function drawSlide(slide: SlideInput, signature: Signature, index = 1, total = 1): Promise<Buffer> {
  const { canvas, x } = newCanvas();
  if (slide.tipo === "chat") await chatLayout(x, slide);
  else if (slide.tipo === "pasos") stepsLayout(x, slide);
  else if (slide.tipo === "cierre") await closingLayout(x, slide);
  else await paintLayout(x, slide);
  if (total > 1) counter(x, index, total);
  sign(x, signature);
  return toJpeg(canvas);
}
