import { cacheLife, cacheTag } from "next/cache";

/** Etiqueta de todas las pantallas cacheadas: `mutate()` la invalida con updateTag tras cada acción. */
export const SCREEN_TAG = "pantallas";

/**
 * Al principio de cada componente `"use cache: private"`: 5 min en el navegador (perfil
 * "pantalla" de next.config.ts) y la etiqueta que invalida cada acción. Sin la etiqueta,
 * `next dev` sirve la versión vieja tras una acción (guarda estas cachés y las regenera
 * en segundo plano) y hay que recargar a mano para ver el cambio.
 */
export function screenCache() {
  cacheLife("pantalla");
  cacheTag(SCREEN_TAG);
}
