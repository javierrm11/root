// Los diseños de LinkedIn, que se alternan (spec 028). Con 5 diseños siempre queda uno libre. Puro (sin servidor).
import { rotation } from "./design-rotation";

export type { DesignPost } from "./design-rotation";

export const DESIGNS = ["cambio", "esquema", "chats", "editor", "mapa"] as const;
export type Design = (typeof DESIGNS)[number];

/** Juegos de colores de cada diseño: el mismo diseño no repite colores dos veces seguidas. */
export const LOOKS = 3;

export const { designFileName, designOf, freeDesigns, nextLook } = rotation(DESIGNS, LOOKS);
