import "server-only";
import { drawCartel } from "./instagram-cartel";
import { drawChat } from "./instagram-chat";
import type { InstagramDesign } from "./instagram-design";
import type { SlideInput } from "./instagram-input";
import type { Draw } from "./instagram-kit";
import { drawMovil } from "./instagram-movil";
import { drawRevista } from "./instagram-revista";
import { newCanvas, toJpeg, type Signature } from "./linkedin-image";

// Imágenes de Instagram (specs 027 y 029): cuatro diseños que se alternan de un post a otro, cada uno con dos juegos de
// colores. Claude pone el contenido; el diseño, el fondo, la firma y dónde va cada cosa los decide root.

const DRAW: Record<InstagramDesign, Draw> = { movil: drawMovil, revista: drawRevista, cartel: drawCartel, chat: drawChat };

/** El fondo de cada diapositiva, 0, 1 o 2 por turnos: el cierre siempre el 2 y nunca dos iguales seguidos. */
export function slideTurn(index: number, total: number): 0 | 1 | 2 {
  if (total > 1 && index === total) return 2;
  const turn = ([0, 1, 2] as const)[(index - 1) % 3];
  return turn === 2 && index === total - 1 ? 0 : turn;
}

export type Where = { design?: InstagramDesign; look?: number; index?: number; total?: number };

/** Dibuja una diapositiva en 1080×1350 (4:5, el alto máximo que admite la API) y la devuelve en JPEG. */
export async function drawSlide(slide: SlideInput, signature: Signature, { design = "movil", look = 0, index = 1, total = 1 }: Where = {}): Promise<Buffer> {
  const { canvas, x } = newCanvas();
  await DRAW[design](x, slide, { look, turn: slideTurn(index, total), index, total, signature });
  return toJpeg(canvas);
}
