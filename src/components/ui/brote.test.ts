// Regresión: Brote sigue verde al cambiar de paleta (specs/fixes/2026-12-01-brote-color-paleta.md).
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { appIcon } from "@/lib/app-icon";
import { PALETTES } from "@/lib/theme";
import { Brote, type BroteMood } from "./brote";

// next/og no pinta aquí: solo se guarda lo que el icono le manda dibujar.
const { iconElements } = vi.hoisted(() => ({ iconElements: [] as unknown[] }));
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(element: unknown) {
      iconElements.push(element);
    }
  },
}));

type Vars = Record<string, string>;
type Shape = { attrs: Vars; style: Vars }; // style: lo heredado y lo propio (fill, stroke, color y variables)
type Rgb = number[];

const MOODS: BroteMood[] = ["feliz", "celebra", "piensa"];
const THEMES = PALETTES.flatMap((p) => (["light", "dark"] as const).map((mode) => ({ palette: p.id, mode })));

/** Figuras del SVG con su color efectivo (atributo o style, propio o heredado). */
function shapes(markup: string): Shape[] {
  const found: Shape[] = [];
  const stack: Vars[] = [{}];
  for (const [, closing, tag, rest, selfClosing] of markup.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    if (closing) {
      stack.pop();
      continue;
    }
    const attrs: Vars = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const style: Vars = { ...stack[stack.length - 1] };
    for (const key of ["fill", "stroke", "color"]) if (attrs[key]) style[key] = attrs[key];
    for (const declaration of (attrs.style ?? "").split(";")) {
      const colon = declaration.indexOf(":");
      if (colon > 0) style[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
    }
    if (["path", "circle", "ellipse"].includes(tag)) found.push({ attrs, style });
    if (!selfClosing) stack.push(style);
  }
  return found;
}

/** Las partes de Brote que toman el color del tema, reconocidas por su geometría. */
function themedParts(markup: string) {
  const all = shapes(markup);
  const pick = (name: string, test: (a: Vars) => boolean, paint: "fill" | "stroke", count: number) => {
    const matches = all.filter((s) => test(s.attrs));
    expect(matches, `figuras de «${name}»`).toHaveLength(count);
    return matches.map((s, i) => {
      const value = s.style[paint] === "currentColor" ? s.style.color : s.style[paint];
      return { name: `${name} ${i + 1}`, value: value ?? "", vars: s.style };
    });
  };
  return {
    body: pick("cuerpo", (a) => !!a.d?.startsWith("M60 42 C"), "fill", 1),
    leaves: pick("hoja", (a) => !!a.d?.startsWith("M60 34 C"), "fill", 2),
    stem: pick("tallo", (a) => !!a.d?.startsWith("M60 34 L"), "stroke", 1),
    dots: all.some((s) => s.attrs.cx === "102")
      ? pick("punto de «piensa»", (a) => a.cx === "102" || a.cx === "110", "fill", 2)
      : [],
  };
}

const rules = [...readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({
  selectors: selectors.split(",").map((s) => s.trim()),
  vars: [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1], m[2].trim()] as const),
}));

/** Variables CSS que globals.css deja en <html> con esa paleta y modo (cascada por especificidad y orden). */
function themeVars(palette: string, mode: string): Vars {
  const data: Vars = { palette, mode };
  const specificity = (selector: string) => {
    const simple = /:root|html|\*|\[data-(palette|mode)(?:=["']?([\w-]+)["']?)?\]/y;
    let weight = 0;
    while (simple.lastIndex < selector.length) {
      const match = simple.exec(selector);
      if (!match || (match[2] && data[match[1]] !== match[2])) return null;
      weight += match[0] === "*" ? 0 : match[0] === "html" ? 1 : 100;
    }
    return weight;
  };
  const applied = rules.flatMap((rule) => {
    const weights = rule.selectors.map(specificity).filter((w) => w !== null);
    return weights.length ? [{ weight: Math.max(...weights), vars: rule.vars }] : [];
  });
  return Object.fromEntries(applied.sort((a, b) => a.weight - b.weight).flatMap((r) => r.vars));
}

/** Sustituye los var() y apunta en `used` todas las variables por las que pasa. */
function expand(value: string, vars: Vars, used: Set<string>, depth = 0): string {
  const start = value.indexOf("var(");
  if (start < 0) return value;
  if (depth > 20) throw new Error(`Variables CSS en bucle: ${value}`);
  let end = start + 4;
  for (let open = 1; open > 0 && end < value.length; end++) open += value[end] === "(" ? 1 : value[end] === ")" ? -1 : 0;
  const [name, ...fallback] = splitTopLevel(value.slice(start + 4, end - 1));
  used.add(name);
  const next = vars[name] ?? (fallback.join(",") || undefined);
  if (next === undefined) throw new Error(`Variable CSS sin definir: ${name}`);
  return expand(value.slice(0, start) + next + value.slice(end), vars, used, depth + 1);
}

function splitTopLevel(text: string): string[] {
  const parts = [""];
  let open = 0;
  for (const char of text) {
    open += char === "(" ? 1 : char === ")" ? -1 : 0;
    if (char === "," && open === 0) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((p) => p.trim());
}

/** Color (ya sin var()) a RGB. Entiende hex, white, black y color-mix(); la mezcla se aproxima en sRGB. */
function rgb(color: string): Rgb {
  const value = color.trim().toLowerCase();
  if (value === "white") return [255, 255, 255];
  if (value === "black") return [0, 0, 0];
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  const mix = value.match(/^color-mix\(([\s\S]*)\)$/)?.[1];
  if (mix) {
    const [, ...stops] = splitTopLevel(mix);
    const [a, b] = stops.map((stop) => {
      const percent = stop.match(/(?:^|\s)([\d.]+)%(?=\s|$)/);
      return { color: rgb(percent ? stop.replace(percent[0], " ") : stop), percent: percent ? Number(percent[1]) : null };
    });
    const pa = a.percent ?? (b.percent === null ? 50 : 100 - b.percent);
    const pb = b.percent ?? 100 - pa;
    return a.color.map((channel, i) => (channel * pa + b.color[i] * pb) / (pa + pb));
  }
  throw new Error(`Color no reconocido por el test: «${color}»`);
}

/** Luminancia relativa (WCAG). */
function luminance(color: Rgb) {
  const [r, g, b] = color.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const render = (mood: BroteMood) => renderToStaticMarkup(createElement(Brote, { mood }));

describe("Brote y la paleta", () => {
  it.each(MOODS)("CA-1: cuerpo, hojas y puntos salen del acento de la paleta, en claro y oscuro (%s)", (mood) => {
    const { body, leaves, stem, dots } = themedParts(render(mood));
    expect(dots).toHaveLength(mood === "piensa" ? 2 : 0);
    for (const part of [...body, ...leaves, ...stem, ...dots]) {
      for (const { palette, mode } of THEMES) {
        const vars = { ...themeVars(palette, mode), ...part.vars };
        const used = new Set<string>();
        const color = expand(part.value, vars, used);
        expect([...used], `${part.name} (${palette}, ${mode}) usa «${part.value}»`).toContain("--accent");
        expect(() => rgb(color), `${part.name} (${palette}, ${mode})`).not.toThrow();
      }
    }
  });

  it("CA-1: el cuerpo es un tono más claro que las hojas en todas las paletas y modos", () => {
    const { body, leaves } = themedParts(render("feliz"));
    for (const { palette, mode } of THEMES) {
      const light = (part: { value: string; vars: Vars }) =>
        luminance(rgb(expand(part.value, { ...themeVars(palette, mode), ...part.vars }, new Set())));
      for (const leaf of leaves) {
        expect(light(body[0]), `cuerpo frente a ${leaf.name} (${palette}, ${mode})`).toBeGreaterThan(light(leaf));
      }
    }
  });

  it.each([
    ["feliz", { "#1F2430": 3, "#FF8FA3": 2, "#FFC53D": 0 }],
    ["celebra", { "#1F2430": 3, "#FF8FA3": 2, "#FFC53D": 2 }],
    ["piensa", { "#1F2430": 3, "#FF8FA3": 2, "#FFC53D": 0 }],
  ] as const)("CA-2: la cara, los mofletes y las estrellas no cambian (%s)", (mood, expected) => {
    const markup = render(mood);
    for (const [color, times] of Object.entries(expected)) {
      expect(markup.split(`"${color}"`).length - 1, color).toBe(times);
    }
  });

  it("CA-3: el icono de la app sigue verde, sin variables CSS", () => {
    iconElements.length = 0;
    appIcon(180);
    expect(iconElements).toHaveLength(1);
    const markup = renderToStaticMarkup(iconElements[0] as ReactElement);
    expect(markup).not.toContain("var(");
    expect(markup).not.toContain("currentColor");
    const { body, leaves, stem } = themedParts(markup);
    expect([...body, ...leaves, ...stem].map((p) => p.value.toUpperCase())).toEqual(["#8FD694", "#5DBB63", "#3E9A4A", "#3E9A4A"]);
  });
});
