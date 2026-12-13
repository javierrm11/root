import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { CvInput } from "./input";

// El PDF del CV adaptado a una oferta (spec 016): A4, una columna y texto real, con una plantilla sencilla que
// leen bien los filtros automáticos de las empresas. Claude solo manda el contenido (CvInput); la app lo maqueta.
// pdf-lib es JS puro y la fuente (DejaVu Sans, con tildes, eñes y «€») viaja con la ruta MCP (next.config.ts).

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = { x: 52, top: 52, bottom: 52 };
const CONTENT_WIDTH = PAGE.width - MARGIN.x * 2;
const TOP = PAGE.height - MARGIN.top;
const BULLET_INDENT = 12;

const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.38, 0.38, 0.42);
const RULE = rgb(0.74, 0.74, 0.78);

type Fonts = { regular: PDFFont; bold: PDFFont };

/** Una línea ya partida por el ancho. `x` es donde empieza el texto; `before` es el aire previo (no cuenta arriba de una página). */
type Row = {
  text: string;
  font: PDFFont;
  size: number;
  leading: number;
  before: number;
  x: number;
  color: RGB;
  /** Viñeta «•» a la izquierda de `x`. */
  bullet?: boolean;
  /** Texto en negrita delante (p. ej. «Lenguajes:»), solo en la primera línea de un párrafo. */
  label?: { text: string; width: number };
  /** Texto alineado a la derecha en la misma línea (el periodo). */
  right?: string;
  /** Raya fina bajo la línea (títulos de sección). */
  rule?: boolean;
};

/** Una unidad no se parte entre páginas: salta entera a la siguiente si no cabe. */
type Unit = Row[];

/** Texto de una sola línea y sin caracteres de control. */
const clean = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

/** Parte `text` en líneas que quepan en `width` (la primera en `firstWidth`). Una palabra más ancha que la línea se parte. */
function wrap(text: string, font: PDFFont, size: number, width: number, firstWidth = width): string[] {
  const measure = (value: string) => font.widthOfTextAtSize(value, size);
  const lines: string[] = [];
  let current = "";
  let limit = firstWidth;
  for (const word of clean(text).split(" ").filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= limit) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
      limit = width;
    }
    let rest = Array.from(word);
    while (measure(rest.join("")) > limit) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut).join("")) > limit) cut--;
      lines.push(rest.slice(0, cut).join(""));
      rest = rest.slice(cut);
      limit = width;
    }
    current = rest.join("");
  }
  if (current) lines.push(current);
  return lines;
}

let fontBytes: Promise<{ regular: Buffer; bold: Buffer }> | null = null;
/** Las fuentes se leen de disco una vez (la misma carpeta `assets/fonts` que las figuras). */
function loadFontBytes() {
  fontBytes ??= Promise.all(
    ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"].map((file) => readFile(join(process.cwd(), "assets", "fonts", file))),
  )
    .then(([regular, bold]) => ({ regular, bold }))
    .catch(() => {
      fontBytes = null;
      throw new Error("No se pudo cargar la fuente del PDF");
    });
  return fontBytes;
}

// ─── Contenido: de CvInput a unidades de líneas ─────────────────────

function buildUnits(cv: CvInput, { regular, bold }: Fonts): Unit[][] {
  const sections: Unit[][] = [];

  const paragraph = (text: string, opts: { size?: number; font?: PDFFont; color?: RGB; before?: number; x?: number; bullet?: boolean; label?: string }): Row[] => {
    const size = opts.size ?? 10;
    const font = opts.font ?? regular;
    const x = MARGIN.x + (opts.x ?? 0);
    const width = PAGE.width - MARGIN.x - x;
    const label = opts.label ? { text: `${opts.label} `, width: bold.widthOfTextAtSize(`${opts.label} `, size) } : undefined;
    const lines = wrap(text, font, size, width, width - (label?.width ?? 0));
    return lines.map((line, i) => ({
      text: line,
      font,
      size,
      leading: size * 1.42,
      before: i === 0 ? (opts.before ?? 0) : 0,
      x,
      color: opts.color ?? INK,
      bullet: i === 0 ? opts.bullet : undefined,
      label: i === 0 ? label : undefined,
    }));
  };

  // Nombre, titular y contacto (sin título de sección).
  const header: Row[] = [];
  const nameLines = wrap(cv.nombre, bold, 22, CONTENT_WIDTH);
  nameLines.forEach((line) => header.push({ text: line, font: bold, size: 22, leading: 28, before: 0, x: MARGIN.x, color: INK }));
  if (cv.titular?.trim()) header.push(...paragraph(cv.titular, { size: 12, color: MUTED, before: 2 }));
  if (cv.contacto.length) {
    // Los datos de contacto se juntan en líneas separadas por « · ». Cada dato va entero.
    const items = cv.contacto.map(clean).filter(Boolean);
    const separator = " · ";
    const lines: string[] = [];
    let current = "";
    for (const item of items) {
      const candidate = current ? `${current}${separator}${item}` : item;
      if (!current || regular.widthOfTextAtSize(candidate, 9.5) <= CONTENT_WIDTH) {
        current = candidate;
      } else {
        lines.push(current);
        current = item;
      }
    }
    if (current) lines.push(current);
    lines.forEach((line, i) => header.push(...paragraph(line, { size: 9.5, color: MUTED, before: i === 0 ? 8 : 0 })));
  }
  sections.push([header]);

  const section = (title: string, units: Unit[]) => {
    if (units.length) sections.push([[{ text: title.toUpperCase(), font: bold, size: 10.5, leading: 15, before: 18, x: MARGIN.x, color: INK, rule: true }], ...units]);
  };

  if (cv.resumen?.trim()) section("Resumen", [paragraph(cv.resumen, { before: 6 })]);

  section(
    "Experiencia",
    (cv.experiencia ?? []).flatMap((job, jobIndex): Unit[] => {
      const period = clean(job.periodo);
      const periodWidth = period ? regular.widthOfTextAtSize(period, 9.5) + 12 : 0;
      const head: Row[] = wrap(job.puesto, bold, 11, CONTENT_WIDTH, CONTENT_WIDTH - periodWidth).map((line, i) => ({
        text: line,
        font: bold,
        size: 11,
        leading: 15.5,
        before: i === 0 ? (jobIndex === 0 ? 6 : 10) : 0,
        x: MARGIN.x,
        color: INK,
        right: i === 0 && period ? period : undefined,
      }));
      head.push(...paragraph(job.empresa, { size: 10, color: MUTED }));
      const bullets = job.puntos.map((point) => paragraph(point, { x: BULLET_INDENT, bullet: true, before: 2.5 }));
      // El encabezado del empleo va con su primer punto: nunca queda solo al final de una página.
      return bullets.length ? [[...head, ...bullets[0]], ...bullets.slice(1)] : [head];
    }),
  );

  section(
    "Proyectos",
    (cv.proyectos ?? []).map((project, i): Unit => [
      ...paragraph(project.nombre, { size: 11, font: bold, before: i === 0 ? 6 : 10 }),
      ...paragraph(project.descripcion, { before: 1 }),
      ...(project.tecnologias.length ? paragraph(project.tecnologias.join(", "), { size: 9.5, color: MUTED, before: 1, label: "Tecnologías:" }) : []),
    ]),
  );

  section(
    "Formación",
    (cv.formacion ?? []).map((study, i): Unit => {
      const period = clean(study.periodo);
      const periodWidth = period ? regular.widthOfTextAtSize(period, 9.5) + 12 : 0;
      const head: Row[] = wrap(study.titulo, bold, 10.5, CONTENT_WIDTH, CONTENT_WIDTH - periodWidth).map((line, j) => ({
        text: line,
        font: bold,
        size: 10.5,
        leading: 15,
        before: j === 0 ? (i === 0 ? 6 : 8) : 0,
        x: MARGIN.x,
        color: INK,
        right: j === 0 && period ? period : undefined,
      }));
      if (clean(study.centro)) head.push(...paragraph(study.centro, { size: 10, color: MUTED }));
      return head;
    }),
  );

  section(
    "Habilidades",
    (cv.habilidades ?? []).map((group, i): Unit => paragraph(group.items.join(", "), { before: i === 0 ? 6 : 3, label: `${clean(group.grupo)}:` })),
  );

  section("Idiomas", (cv.idiomas ?? []).length ? [paragraph((cv.idiomas ?? []).join(" · "), { before: 6 })] : []);

  return sections;
}

// ─── Maquetación: unidades a páginas ────────────────────────────────

/** Genera el PDF del CV adaptado. Lanza si no se puede cargar la fuente. */
export async function renderCvPdf(cv: CvInput): Promise<Uint8Array> {
  const bytes = await loadFontBytes();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fonts: Fonts = {
    regular: await pdf.embedFont(bytes.regular, { subset: true }),
    bold: await pdf.embedFont(bytes.bold, { subset: true }),
  };
  pdf.setTitle(clean(cv.nombre));
  pdf.setAuthor(clean(cv.nombre));
  pdf.setProducer("root");
  pdf.setCreator("root");

  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height]);
  let y = TOP;
  let atTop = true;
  const newPage = () => {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    y = TOP;
    atTop = true;
  };

  const draw = (row: Row) => {
    const before = atTop ? 0 : row.before;
    // Una línea nunca se corta por abajo: si no cabe, empieza una página (solo pasa con unidades más altas que una página).
    if (!atTop && y - before - row.leading < MARGIN.bottom) newPage();
    y -= atTop ? 0 : before;
    const baseline = y - row.size;
    let x = row.x;
    if (row.bullet) page.drawText("•", { x: x - BULLET_INDENT + 1, y: baseline, size: row.size, font: row.font, color: row.color });
    if (row.label) {
      page.drawText(row.label.text, { x, y: baseline, size: row.size, font: fonts.bold, color: INK });
      x += row.label.width;
    }
    page.drawText(row.text, { x, y: baseline, size: row.size, font: row.font, color: row.color });
    if (row.right) {
      const width = fonts.regular.widthOfTextAtSize(row.right, 9.5);
      page.drawText(row.right, { x: PAGE.width - MARGIN.x - width, y: baseline + (row.size - 9.5) * 0.15, size: 9.5, font: fonts.regular, color: MUTED });
    }
    if (row.rule) {
      page.drawLine({ start: { x: MARGIN.x, y: y - row.leading + 2 }, end: { x: PAGE.width - MARGIN.x, y: y - row.leading + 2 }, thickness: 0.6, color: RULE });
    }
    y -= row.leading;
    atTop = false;
  };

  const place = (unit: Unit) => {
    if (!unit.length) return;
    const height = unit.reduce((sum, row, i) => sum + (i === 0 && atTop ? 0 : row.before) + row.leading, 0);
    if (!atTop && y - height < MARGIN.bottom) newPage();
    unit.forEach(draw);
  };

  // Cada sección empieza con su título pegado a su primera unidad (nunca un título solo al final de una página).
  for (const units of buildUnits(cv, fonts)) {
    const [first, ...rest] = units;
    if (first.length > 0 && rest.length > 0 && first[0].rule) {
      place([...first, ...rest[0]]);
      rest.slice(1).forEach(place);
    } else {
      place(first);
      rest.forEach(place);
    }
  }

  return pdf.save();
}
