// Pestaña «Resumen» del tema (spec 011, CA-15 a CA-18): vacía, con resumen, que quepa en el iPhone
// y el enlace del aviso (?tema=&apartado=resumen). Solo lee: el resumen lo escribe Claude por MCP.
import { createCanvas } from "@napi-rs/canvas";
import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { abrirTema, expect, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

// Spec 014 suma «Fórmulas» al final: con cinco pestañas la barra puede desplazarse en el iPhone.
const TABS = ["Archivos", "Tipos", "Contenidos", "Resumen", "Fórmulas"];
const EMPTY =
  "Aún no hay resumen de este tema. Claude lo escribe leyendo la teoría y los boletines del tema, con ejemplos e imágenes si se los pides. " +
  "Luego puedes pedirle que lo amplíe o lo rehaga.";
const NO_FILES = "Sube antes la teoría en Archivos: es de donde lo saca Claude.";

const apartados = (panel: Locator, title: string) => panel.getByRole("tablist", { name: `Apartados de ${title}`, exact: true });
const temas = (page: Page) => page.getByRole("tablist", { name: "Temas", exact: true });

/** Abre la pestaña «Resumen» del tema visible y devuelve su panel. */
async function abrirResumen(panel: Locator) {
  await panel.getByRole("tab", { name: "Resumen", exact: true }).click();
  const resumen = panel.getByRole("tabpanel", { name: "Resumen", exact: true });
  await expect(resumen).toBeVisible();
  return resumen;
}

test("CA-15: tema sin resumen ni archivos: pestaña tras Contenidos, texto vacío y «Pedir a Claude» sin el modo", async ({ page, sembrar }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const panel = await abrirTema(page, "Árboles");
  const contenidos = apartados(panel, "Árboles").getByRole("tab", { name: "Contenidos", exact: true });
  await expect(contenidos.locator("xpath=following-sibling::*[1]")).toHaveText("Resumen");

  const resumen = await abrirResumen(panel);
  await expect(resumen).toContainText(EMPTY);
  await expect(resumen).toContainText(NO_FILES);

  await resumen.getByRole("button", { name: "Pedir a Claude", exact: true }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  for (const label of ["Extensión", "Ejemplos prácticos", "Figuras", "Qué leer"]) await expect(form.getByLabel(label)).toBeVisible();
  await expect(form.getByText("Qué hacer con el resumen actual")).toHaveCount(0);
  await form.getByText("Ver el mensaje").click();
  const message = form.locator("details p");
  await expect(message).toContainText(topic.id);
  await expect(message).toContainText("guardar_resumen_tema");
});

test("CA-16: el resumen con fecha, título, fórmula y figuras; sin fecha si no la hay; sin editar ni borrar", async ({ page, sembrar, usuario }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const figure = randomUUID();
  const summary = `## Idea principal\n\nEl cuadrado es $x^2$.\n\n![Grafo del tema](figura:${figure})\n\n![Figura perdida](figura:${randomUUID()})`;
  const first = await sembrar("topics", { subject_id: subject.id, title: "Árboles", position: 0, summary, summary_at: "2026-12-03T10:00:00Z" });
  await sembrar("topics", { subject_id: subject.id, title: "Caminos", position: 1, summary: "Solo texto del segundo tema.", summary_at: null });
  const path = `${usuario.id}/figuras/${figure}.png`;
  await usuario.db.storage.from("files").upload(path, createCanvas(40, 20).toBuffer("image/png"), { contentType: "image/png" });
  await sembrar("study_figures", { id: figure, topic_id: first.id, storage_path: path, description: "Grafo del tema", source: "dibujo" });

  await page.goto(`/estudios/asignatura/${subject.id}`);

  // El segundo: su texto, sin la línea «Actualizado».
  const second = await abrirResumen(await abrirTema(page, "Caminos"));
  await expect(second).toContainText("Solo texto del segundo tema.");
  await expect(second.getByText(/Actualizado/)).toHaveCount(0);
  await expect(second.getByRole("button", { name: /editar|borrar/i })).toHaveCount(0);

  // El primero: fecha, Markdown con KaTeX y figuras, y «Pedir cambios a Claude» con el modo.
  const resumen = await abrirResumen(await abrirTema(page, "Árboles"));
  await expect(resumen.getByText("Actualizado el 3 dic")).toBeVisible();
  await expect(resumen.getByRole("heading", { name: "Idea principal" })).toBeVisible();
  await expect(resumen.locator(".katex").first()).toBeVisible();
  const image = resumen.getByRole("img", { name: "Grafo del tema" });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(resumen.getByText("[Figura perdida]")).toBeVisible();
  await expect(resumen.getByRole("button", { name: /editar|borrar/i })).toHaveCount(0);

  await resumen.getByRole("button", { name: "Pedir cambios a Claude", exact: true }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  await expect(form.getByLabel("Qué hacer con el resumen actual")).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-17: en el iPhone, las cinco pestañas del tema están en orden y las dos primeras y la elegida se ven (la barra puede desplazarse)", async ({
  page,
  sembrar,
}) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  await sembrar("topics", { subject_id: subject.id, title: "Árboles" });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const panel = await abrirTema(page, "Árboles");
  const tablist = apartados(panel, "Árboles");
  await expect(tablist.getByRole("tab")).toHaveText(TABS);
  await expect(tablist.getByRole("tab", { name: "Archivos", exact: true })).toBeInViewport();
  await expect(tablist.getByRole("tab", { name: "Tipos", exact: true })).toBeInViewport();
  // La pestaña elegida siempre se alcanza (si no cabe, se centra al elegirla).
  await abrirResumen(panel);
  await expect(tablist.getByRole("tab", { name: "Resumen", exact: true })).toBeInViewport();
  await panel.getByRole("tab", { name: "Fórmulas", exact: true }).click();
  await expect(tablist.getByRole("tab", { name: "Fórmulas", exact: true })).toBeInViewport();
});

test("CA-18: ?tema=&apartado=resumen abre ese tema en su resumen; un tema ajeno o un apartado desconocido se ignoran", async ({
  page,
  sembrar,
}) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const first = await sembrar("topics", { subject_id: subject.id, title: "Árboles", position: 0 });
  const second = await sembrar("topics", { subject_id: subject.id, title: "Caminos", position: 1, summary: "Resumen de caminos mínimos." });
  const other = await sembrar("subjects", { name: unique("Otra") });
  const foreign = await sembrar("topics", { subject_id: other.id, title: "De otra" });

  await page.goto(`/estudios/asignatura/${subject.id}?tema=${second.id}&apartado=resumen`);
  await expect(temas(page).getByRole("tab", { name: "Caminos", exact: true })).toHaveAttribute("aria-selected", "true");
  const panel = page.locator(`[data-topic-id="${second.id}"]`);
  await expect(panel.getByRole("tab", { name: "Resumen", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("tabpanel", { name: "Resumen", exact: true })).toContainText("Resumen de caminos mínimos.");
  await expect(panel.getByText("Resumen de caminos mínimos.")).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Como sin parámetros: el primer tema, en «Tipos» (la fixture falla si sale «Algo ha fallado»).
  await page.goto(`/estudios/asignatura/${subject.id}?tema=${foreign.id}&apartado=nada`);
  await expect(temas(page).getByRole("tab", { name: "Árboles", exact: true })).toHaveAttribute("aria-selected", "true");
  const visible = page.locator(`[data-topic-id="${first.id}"]`);
  await expect(visible).toBeVisible();
  await expect(visible.getByRole("tab", { name: "Tipos", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.waitForLoadState("networkidle");
});
