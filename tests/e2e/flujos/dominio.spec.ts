// Dominio automático en la ficha del tema (spec 010): «auto» con su desglose, fijarlo a mano
// y «Volver a automático». El aviso viejo de «dominio sugerido · Aplicar» ya no existe.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { abrirTema, expect, test } from "../support/fixtures";
import { unique } from "../support/seed";

type Sembrar = (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>;

/**
 * Tema con 3/5 contenidos hechos y un tipo de ejercicio dominado sin tandas.
 * Calculado: tipos 1/1 (·3), tandas 0 (·3), contenidos 0,6 (·2) → round(5 × 4,2 / 8) = round(2,625) = 3.
 */
async function sembrarTema(sembrar: Sembrar) {
  const subject = await sembrar("subjects", { name: unique("Estadística") });
  const title = unique("Contrastes");
  const topic = await sembrar("topics", { subject_id: subject.id, title });
  for (let i = 0; i < 5; i++) await sembrar("topic_contents", { topic_id: topic.id, title: `Contenido ${i + 1}`, done: i < 3, position: i });
  await sembrar("exercise_types", { topic_id: topic.id, name: unique("Test de hipótesis"), status: "dominado" });
  return { subjectId: subject.id, title };
}

/** Abre el desplegable del dominio si no lo está (al repintar puede quedarse abierto o cerrado). */
async function abrirDominio(page: Page, title: string, summary: string | RegExp, inside: string | RegExp) {
  const item = await abrirTema(page, title);
  await expect(item.getByText(summary)).toBeVisible();
  if (!(await item.getByText(inside).isVisible())) await item.getByText(summary).click();
  await expect(item.getByText(inside)).toBeVisible();
  return item;
}

const BREAKDOWN = /1\/1 tipos\s·\standas 0\s%\s·\s3\/5 contenidos/;

test("CA-6: el dominio sale en «auto» con su desglose, se fija a mano y vuelve a automático", async ({ page, sembrar }) => {
  const { subjectId, title } = await sembrarTema(sembrar);
  await page.goto(`/estudios/asignatura/${subjectId}`);

  // En automático: «Dominio 3/5 · auto» y, al abrirlo, el desglose.
  let item = await abrirDominio(page, title, "Dominio 3/5 · auto", BREAKDOWN);
  await expect(item.getByText("Volver a automático")).toHaveCount(0);

  // El aviso de «dominio sugerido» de la pestaña de tipos ya no existe.
  await expect(page.getByText(/dominio sugerido/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aplicar", exact: true })).toHaveCount(0);

  // Tocar un punto lo fija a mano con ese valor.
  await item.getByRole("button", { name: "Dominio 4", exact: true }).click();
  item = await abrirDominio(page, title, "Dominio 4/5 · a mano", "Calculado: 3/5");
  await expect(item.getByRole("group", { name: "Dominio 4 de 5" })).toBeAttached();

  // A mano persiste al recargar.
  await page.reload();
  item = await abrirDominio(page, title, "Dominio 4/5 · a mano", "Calculado: 3/5");

  // «Volver a automático»: otra vez el calculado.
  await item.getByRole("button", { name: "Volver a automático" }).click();
  item = await abrirDominio(page, title, "Dominio 3/5 · auto", BREAKDOWN);
  await expect(item.getByText("Calculado: 3/5")).toHaveCount(0);
  await page.reload();
  await abrirDominio(page, title, "Dominio 3/5 · auto", BREAKDOWN);
});

test("CA-6 @a11y: el desplegable del dominio, a mano, sin violaciones críticas", async ({ page, sembrar }) => {
  const { subjectId, title } = await sembrarTema(sembrar);
  await page.goto(`/estudios/asignatura/${subjectId}`);
  const item = await abrirDominio(page, title, "Dominio 3/5 · auto", BREAKDOWN);
  await item.getByRole("button", { name: "Dominio 4", exact: true }).click();
  await abrirDominio(page, title, "Dominio 4/5 · a mano", "Calculado: 3/5");
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "critical").map((v) => v.id)).toEqual([]);
});
