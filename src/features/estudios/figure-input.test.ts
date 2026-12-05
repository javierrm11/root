import { describe, expect, it } from "vitest";
import { CropInput, SvgInput, figureId, figureIds, figureMarkdown, prepareSvg } from "./figure-input";

const svg = (inner: string, attrs = 'viewBox="0 0 100 50"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;

describe("recorte (CA-4)", () => {
  it("acepta un rectángulo dentro de la página", () => {
    expect(CropInput.safeParse({ x: 0.1, y: 0, ancho: 0.9, alto: 0.5 }).success).toBe(true);
  });

  it.each([
    { x: -0.1, y: 0, ancho: 0.5, alto: 0.5 },
    { x: 0, y: 0, ancho: 1.2, alto: 0.5 },
    { x: 0.6, y: 0, ancho: 0.5, alto: 0.5 },
    { x: 0, y: 0, ancho: 0.01, alto: 0.5 },
  ])("rechaza %j", (crop) => {
    expect(CropInput.safeParse(crop).success).toBe(false);
  });
});

describe("SVG (CA-6)", () => {
  it("acepta un dibujo normal con referencias internas", () => {
    expect(SvgInput.safeParse(svg('<circle cx="5" cy="5" r="4"/><use href="#a"/><rect fill="url(#g)"/>')).success).toBe(true);
  });

  it.each([
    svg("<script>alert(1)</script>"),
    svg("<foreignObject><p>x</p></foreignObject>"),
    svg('<image href="https://example.com/a.png"/>'),
    svg('<image xlink:href="file:///etc/passwd"/>'),
    svg('<rect style="fill:url(http://example.com/x)"/>'),
    svg("<style>@import 'x.css';</style>"),
    svg(`<text>${"a".repeat(100_000)}</text>`),
    svg("<circle/>", ""),
    "<p>no es un svg</p>",
  ])("rechaza %.60s", (bad) => {
    expect(SvgInput.safeParse(bad).success).toBe(false);
  });

  it("pone nuestra fuente y escala al lado máximo", () => {
    const out = prepareSvg(svg('<text font-family="Arial" style="font-family: serif;fill:red">a</text>', 'width="10" height="5"'));
    expect(out).toContain('width="1400" height="700" viewBox="0 0 10 5" font-family="RootFig"');
    expect(out).not.toMatch(/Arial|serif/);
    expect(out).toContain("fill:red");
  });
});

describe("cita en Markdown", () => {
  it("va y vuelve", () => {
    expect(figureMarkdown("Grafo [A]", "abc")).toBe("![Grafo A](figura:abc)");
    expect(figureId("figura:abc")).toBe("abc");
    expect(figureId("https://x")).toBeNull();
  });
});

describe("figuras citadas en un resumen (spec 011, CA-4)", () => {
  const uuid1 = "0b8e7a0e-3f1c-4d8e-9a55-0b6a1f2c3d4e";
  const uuid2 = "7d1f2c3a-9b4e-4c5d-8e6f-1a2b3c4d5e6f";

  it("CA-4: devuelve los uuid citados una sola vez y en orden; ignora lo que no es uuid y los enlaces", () => {
    const md = `![a](figura:${uuid1}) texto ![b](figura:${uuid2}) ![a otra vez](figura:${uuid1}) ![d](figura:no-es-uuid) ![c](http://x/y.png)`;
    expect(figureIds(md)).toEqual([uuid1, uuid2]);
  });

  it("CA-4: el mismo uuid en mayúsculas y en minúsculas sale una vez, tal como se citó primero", () => {
    const upper = uuid1.toUpperCase();
    expect(figureIds(`![x](figura:${upper}) y ![y](figura:${uuid1})`)).toEqual([upper]);
  });

  it("CA-4: sin figuras, ninguno", () => {
    expect(figureIds("")).toEqual([]);
    expect(figureIds("## Tema\n\nSolo texto y ![foto](https://x/y.png)")).toEqual([]);
  });
});
