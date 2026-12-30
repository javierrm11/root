// Imágenes de LinkedIn (spec 024): qué se acepta y que cada tipo se dibuja en 1080×1350 con los recursos del repo.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { drawLinkedinImage, OWNER_SIGNATURE } from "./linkedin-image";
import { LinkedinImageInput, PHOTOS } from "./linkedin-image-input";
import { LinkedinPostInput } from "./linkedin-input";

const id = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 640"><circle cx="400" cy="300" r="90" fill="#4fc3ff"/><text x="20" y="60" font-size="40" fill="#fff">θ = 3</text></svg>';
const titular = "Un titular bastante largo para comprobar que cabe en la plantilla";
const samples = [
  { tipo: "foto", titular, foto: "cuaderno" },
  { tipo: "lista", titular, foto: "escritorio", filas: [{ texto: "Uno", icono: "bot", valor: "0,05" }, { texto: "Dos", detalle: "Con detalle", icono: "plug", tono: "rojo" }] },
  { tipo: "comparacion", titular, apoyo: titular, lados: [{ etiqueta: "A", cifra: "5,6", nota: "Nota", tono: "ambar" }, { etiqueta: "B", cifra: "0,0000016", tono: "celeste" }] },
  { tipo: "barras", titular, barras: [{ etiqueta: "A", valor: 30, texto: "30", tono: "celeste" }, { etiqueta: "B", valor: 448, texto: "448", tono: "ambar" }] },
  { tipo: "intervalos", titular, filas: [{ nombre: "A", desde: -1.6, hasta: 12.6, media: 5.5, tono: "ambar" }, { nombre: "Hasta infinito", desde: 0.9, referencia: 1, tono: "celeste", veredicto: "Bien" }] },
  { tipo: "proporcion", titular, total: 7, marcados: 1, icono: "bell", tono: "celeste", leyenda: "real", resto: "falsas" },
  { tipo: "cifra", titular, cifra: "(T − P)²", foto: "pantalla" },
  { tipo: "dibujo", titular },
];

describe("imagen del post (spec 024)", () => {
  it.each(samples)("dibuja «$tipo» en 1080×1350", async (sample) => {
    const file = await drawLinkedinImage(LinkedinImageInput.parse(sample), OWNER_SIGNATURE, sample.tipo === "dibujo" ? svg : undefined);
    const image = await loadImage(file);
    expect([image.width, image.height]).toEqual([1080, 1350]);
  });

  it("todas las fotos del catálogo están en el repo", () => {
    for (const name of Object.keys(PHOTOS)) expect(existsSync(join("assets", "linkedin", "fotos", `${name}.jpg`)), name).toBe(true);
  });

  it("rechaza un tipo, una foto o un icono que no existen, y un intervalo al revés", () => {
    for (const bad of [
      { tipo: "collage", titular },
      { tipo: "foto", titular, foto: "../../.env" },
      { ...samples[5], icono: "inventado" },
      { ...samples[5], marcados: 9 },
      { tipo: "intervalos", titular, filas: [{ nombre: "A", desde: 3, hasta: 1, tono: "celeste" }] },
    ]) {
      expect(LinkedinImageInput.safeParse(bad).success, JSON.stringify(bad).slice(0, 50)).toBe(false);
    }
  });

  it("con id basta con lo que cambia; sin id hacen falta título, texto, día y hora", () => {
    const image = { imagen: samples[0], imagen_descripcion: "Un cuaderno" };
    expect(LinkedinPostInput.safeParse({ id, ...image }).success).toBe(true);
    expect(LinkedinPostInput.safeParse(image).error?.issues.map((i) => i.path[0])).toEqual(["titulo", "texto", "dia", "hora"]);
  });

  it("la imagen vale también como texto JSON, con la misma validación, y la herramienta enseña sus tipos", () => {
    const parse = (imagen: unknown) => LinkedinPostInput.safeParse({ id, imagen_descripcion: "Algo", imagen });
    expect(parse(JSON.stringify(samples[3])).data?.imagen).toEqual(samples[3]);
    expect(parse('{"tipo":"collage"}').success).toBe(false);
    expect(parse("no es json").success).toBe(false);
    const schema = JSON.stringify(z.toJSONSchema(LinkedinPostInput, { io: "input" }).properties?.imagen);
    expect(schema).toContain("comparacion");
    expect(schema).toContain("carretera");
  });

  it("el dibujo necesita su SVG, y el SVG solo va con un dibujo; las dos cosas piden descripción", () => {
    const parse = (fields: object) => LinkedinPostInput.safeParse({ id, imagen_descripcion: "Algo", ...fields }).success;
    expect(parse({ imagen: samples[7] })).toBe(false);
    expect(parse({ imagen: samples[7], imagen_svg: svg })).toBe(true);
    expect(parse({ imagen: samples[0], imagen_svg: svg })).toBe(false);
    expect(parse({ imagen: samples[0], imagen_descripcion: undefined })).toBe(false);
  });
});
