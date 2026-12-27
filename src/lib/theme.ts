// Paletas disponibles. Los colores viven en globals.css; aquí solo lo que necesita JS.

export const PALETTES = [
  { id: "tallo", name: "Tallo (verde)", dark: "#0F1612", light: "#F3F6F2", accent: "#1F6B45" },
  { id: "azul", name: "Azul (widgets)", dark: "#13151B", light: "#F2F3F6", accent: "#3557D6" },
  { id: "grafito", name: "Grafito y lima", dark: "#1F2024", light: "#F6F6F3", accent: "#C5F06A" },
  { id: "indigo", name: "Pizarra e índigo", dark: "#1C1E26", light: "#F4F5F9", accent: "#9C9EFF" },
  { id: "oceano", name: "Océano y menta", dark: "#1A2129", light: "#F3F6F8", accent: "#5FE0C1" },
  { id: "bosque", name: "Bosque y ámbar", dark: "#1E2220", light: "#F5F4EF", accent: "#F2B544" },
  { id: "ciruela", name: "Ciruela y coral", dark: "#221E25", light: "#F8F5F6", accent: "#FF8A6B" },
  { id: "rosa", name: "Rosa", dark: "#241A1F", light: "#FDF1F6", accent: "#D6336C" },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
export type Mode = "dark" | "light";

export const DEFAULT_PALETTE: PaletteId = "tallo";
export const DEFAULT_MODE: Mode = "light";
export const STORAGE_KEYS = { palette: "root-palette", mode: "root-mode" } as const;

/** Color de fondo (y de la barra de estado) de cada paleta y modo, para el script de abajo. */
const BACKGROUNDS = Object.fromEntries(PALETTES.map((p) => [p.id, { dark: p.dark, light: p.light }]));

/**
 * Script que aplica el tema guardado antes del primer pintado (evita parpadeo)
 * y pinta la barra de estado del iPhone (meta theme-color) con el fondo de ese tema.
 */
export const themeScript = `(function(){try{var d=document.documentElement,b=${JSON.stringify(BACKGROUNDS)};var p=localStorage.getItem("${STORAGE_KEYS.palette}")||"${DEFAULT_PALETTE}",m=localStorage.getItem("${STORAGE_KEYS.mode}")||"${DEFAULT_MODE}";d.dataset.palette=p;d.dataset.mode=m;var c=(b[p]||b["${DEFAULT_PALETTE}"])[m==="light"?"light":"dark"];var s=function(){var t=document.querySelector('meta[name="theme-color"]');if(t)t.setAttribute("content",c);return t};if(!s())document.addEventListener("DOMContentLoaded",s);}catch(e){}})();`;
