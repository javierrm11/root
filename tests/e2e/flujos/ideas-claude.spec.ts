// Valoración de ideas con Claude en la pantalla (spec 001). La valoración se siembra como la guardaría Claude.
import AxeBuilder from "@axe-core/playwright";
import { expect, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

const KEYS = ["pain", "market", "monetization", "competition", "speed", "fit", "advantage"];
const all = (n: number) => Object.fromEntries(KEYS.map((k) => [k, n]));
const STALE = /Has cambiado la idea después de esta valoración/;

test("una idea nueva se puede mandar a Claude, pero desde la lista (CA-1, CA-4)", async ({ page }) => {
  const title = unique("App");
  await page.goto("/proyectos/ideas");
  await page.getByRole("button", { name: "Nueva idea" }).click();
  const form = sheet(page, "Nueva idea");
  await expect(form.getByRole("button", { name: "Pedir a Claude" })).toHaveCount(0);
  await form.getByLabel("La idea").fill(title);
  await form.getByRole("button", { name: "Guardar idea" }).click();
  const idea = page.locator("details").filter({ hasText: title }).first();
  await idea.locator("summary").first().click();
  await expect(idea.getByRole("button", { name: "Pedir a Claude" })).toBeVisible();
  await expect(idea.getByText("Valoración de Claude")).toHaveCount(0);
  await expect(idea.getByRole("button", { name: "Aplicar notas de Claude" })).toHaveCount(0);
});

test("ver la valoración, aplicar sus notas y avisar si la idea cambia (CA-13 a CA-17, CA-19, CA-25)", async ({ page, sembrar }) => {
  const title = unique("Tutor");
  await sembrar("ideas", {
    title,
    description: "Tutor con IA",
    ...all(5),
    claude_review: "## Riesgos\n\nMucha competencia.",
    claude_scores: all(8),
    claude_review_at: new Date().toISOString(),
    claude_review_basis: JSON.stringify([title, "Tutor con IA"]),
  });

  await page.goto("/proyectos/ideas");
  const idea = page.locator("details").filter({ hasText: title }).first();
  const summary = idea.locator("summary").first();
  await summary.click();
  await expect(summary).toContainText("5,0");
  await expect(idea.getByText("Nota de Claude: 8,0")).toBeVisible();
  await expect(idea.getByText("Nota de Claude: 8", { exact: true })).toHaveCount(7);
  await expect(idea.getByRole("button", { name: "Pedir otra valoración" })).toBeVisible();
  await expect(idea.getByText(STALE)).toHaveCount(0);
  const analysis = idea.locator("details");
  await expect(analysis.getByRole("heading", { name: "Riesgos" })).toBeHidden();
  await analysis.locator("summary").click();
  await expect(analysis.locator(".md h2")).toHaveText("Riesgos");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "critical").map((v) => v.id)).toEqual([]);

  // CA-16: cancelar la confirmación no cambia nada.
  const apply = idea.getByRole("button", { name: "Aplicar notas de Claude" });
  page.removeAllListeners("dialog");
  page.once("dialog", (d) => void d.dismiss());
  await apply.click();
  await page.reload();
  await summary.click();
  await expect(summary).toContainText("5,0");

  // CA-15, CA-17: aplicar.
  page.once("dialog", (d) => void d.accept());
  await apply.click();
  await expect(summary).toContainText("8,0");
  await expect(apply).toHaveCount(0);
  await expect(idea.getByText(STALE)).toHaveCount(0);

  // CA-19: al cambiar la descripción, la valoración queda marcada.
  await idea.getByRole("button", { name: "Editar" }).click();
  const edit = sheet(page, "Editar idea");
  await edit.getByLabel("Descripción").fill("Otra cosa distinta");
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(idea.getByText(STALE)).toBeVisible();
});

test("Ajustes lista las dos herramientas nuevas (CA-24)", async ({ page }) => {
  await page.goto("/ajustes");
  for (const name of ["ver_idea", "guardar_valoracion_idea"]) {
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
});
