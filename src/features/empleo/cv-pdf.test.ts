// Empleo (spec 016, CA-6): el PDF del CV adaptado. Se genera con renderCvPdf (sin red) y se lee con unpdf:
// es un PDF de verdad, con texto real, tildes, eñes y «€», y con saltos de página que no cortan ninguna línea.
// `server-only` ya lo sustituye el alias de vitest.
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { renderCvPdf } from "./cv-pdf";
import type { CvInput } from "./input";

const cv: CvInput = {
  nombre: "María Ñandú Núñez",
  titular: "Desarrolladora web full stack",
  contacto: ["maria@example.com", "+34 600 000 000", "Madrid, España", "github.com/maria"],
  resumen: "Desarrolladora con experiencia en tiendas online, APIs y mucho cariño por los detalles.",
  experiencia: [
    {
      puesto: "Desarrolladora backend",
      empresa: "Ñandú Software",
      periodo: "2022 - 2024",
      puntos: ["Redujo un 30 % el coste de la nube: pasó de 5 000 € a 3 500 € al mes", "Migró la facturación a una cola de mensajes"],
    },
  ],
  proyectos: [{ nombre: "Tienda online", descripcion: "Una tienda con pagos, carrito y panel de pedidos.", tecnologias: ["Next.js", "Stripe", "PostgreSQL"] }],
  formacion: [{ titulo: "Grado en Ingeniería Informática", centro: "Universidade de Santiago de Compostela", periodo: "2018 - 2022" }],
  habilidades: [{ grupo: "Lenguajes", items: ["TypeScript", "SQL", "Python"] }],
  idiomas: ["Español (nativo)", "Inglés (B2)", "Gallego (nativo)"],
};

/** El texto de cada página, tal como lo extrae un lector de PDF. */
async function read(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text, totalPages } = await extractText(pdf, { mergePages: false });
  return { pages: text as string[], totalPages };
}

/** Sin espacios ni saltos: un texto partido en varias líneas se compara igual que el original. */
const squash = (text: string) => text.replace(/\s+/g, "");

describe("renderCvPdf (CA-6)", () => {
  it("CA-6: los bytes empiezan por «%PDF-»", async () => {
    const bytes = await renderCvPdf(cv);
    expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("CA-6: el texto extraído contiene el nombre, el puesto, un punto de la experiencia y «Ñandú»", async () => {
    const { pages } = await read(await renderCvPdf(cv));
    const text = squash(pages.join(" "));
    expect(text).toContain(squash("María Ñandú Núñez"));
    expect(text).toContain(squash("Desarrolladora backend"));
    expect(text).toContain(squash("Migró la facturación a una cola de mensajes"));
    expect(text).toContain("Ñandú");
  });

  it("CA-6: respeta tildes, eñes, «€» y «ó»", async () => {
    const { pages } = await read(await renderCvPdf(cv));
    const text = squash(pages.join(" "));
    expect(text).toContain("5000€");
    expect(text).toContain("Ingeniería");
    expect(text).toContain("Migró");
    expect(text).toContain("Núñez");
    expect(text).toContain("España");
  });

  it("CA-6: lleva las secciones del CV (contacto, resumen, proyectos, formación, habilidades e idiomas)", async () => {
    const { pages } = await read(await renderCvPdf(cv));
    const text = squash(pages.join(" "));
    for (const part of ["maria@example.com", "Una tienda con pagos", "Stripe", "Universidade de Santiago", "TypeScript", "Inglés(B2)"]) {
      expect(text, part).toContain(squash(part));
    }
  });

  it("CA-6: un CV con 40 puntos da más de una página y no corta ninguna línea", async () => {
    const points = Array.from({ length: 40 }, (_, i) => `Punto ${i + 1}: ${"resolví un problema difícil de rendimiento en producción ".repeat(3).trim()} (marca${i + 1})`);
    const long: CvInput = {
      ...cv,
      experiencia: Array.from({ length: 5 }, (_, job) => ({
        puesto: `Puesto ${job + 1}`,
        empresa: "Acme",
        periodo: "2020 - 2024",
        puntos: points.slice(job * 8, job * 8 + 8),
      })),
    };
    const { pages, totalPages } = await read(await renderCvPdf(long));
    expect(totalPages).toBeGreaterThan(1);
    expect(pages).toHaveLength(totalPages);

    // Todo el texto de cada punto está en alguna página: ninguna línea se pierde al saltar de página ni se corta por el margen.
    const text = squash(pages.join(" "));
    for (const point of points) expect(text, point.slice(0, 20)).toContain(squash(point));
    // Y ninguna página queda vacía.
    for (const [i, page] of pages.entries()) expect(page.trim().length, `página ${i + 1}`).toBeGreaterThan(0);
  });

  it("CA-6: un CV mínimo (solo nombre y formación) también se genera", async () => {
    const minimal: CvInput = { nombre: "Ana", contacto: ["ana@example.com"], formacion: [{ titulo: "FP Superior DAW", centro: "IES", periodo: "2020" }] };
    const { pages, totalPages } = await read(await renderCvPdf(minimal));
    expect(totalPages).toBe(1);
    expect(squash(pages.join(" "))).toContain("FPSuperiorDAW");
  });
});
