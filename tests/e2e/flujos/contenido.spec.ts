// Contenido: idea → guion → grabar, en Pipeline y en Hoy (CA-25, CA-26).
import { formatShortDay } from "../support/fechas";
import { cifra, expect, ir, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("de la idea al vídeo listo para grabar (CA-25, CA-26)", async ({ page, hoy }) => {
  const title = unique("Recursividad");
  const hook = unique("Si entiendes esto");

  await page.goto("/contenido/ideas");
  await page.getByRole("button", { name: "Nueva idea" }).click();
  const form = sheet(page, "Nueva idea");
  await form.getByLabel("La idea").fill(title);
  await form.getByLabel("Gancho (primeros 3 segundos)").fill(hook);
  await form.getByRole("button", { name: "Guardar" }).click();
  await page.getByRole("button", { name: "Pasar a guion" }).click();

  await expect(page).toHaveURL(/\/contenido\/video\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const script = seccion(page, "Guion");
  await expect(script).toContainText(hook);
  await expect(page.getByRole("button", { name: "Pasar a grabar" })).toBeVisible();
  const videoUrl = page.url();

  await page.getByRole("link", { name: "Contenido", exact: true }).filter({ visible: true }).first().click();
  await page.getByRole("link", { name: "Ideas", exact: true }).click();
  await expect(page.getByRole("link", { name: "En el pipeline" })).toBeVisible();

  await page.waitForLoadState("networkidle");
  await page.goto(videoUrl);
  await page.getByRole("button", { name: "Editar vídeo" }).click();
  const edit = sheet(page, "Editar vídeo");
  await edit.getByLabel("Grabar", { exact: true }).and(edit.locator('input[type="date"]')).fill(hoy);
  await edit.getByLabel("Desarrollo").fill("Muñecas rusas");
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(cifra(page, "Grabar")).toContainText(formatShortDay(hoy));
  await expect(script).toContainText("Muñecas rusas");
  await page.getByRole("button", { name: "Pasar a grabar" }).click();
  await expect(page.getByRole("button", { name: "Pasar a editar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Pasar a editar" })).toBeVisible();

  await page.getByRole("link", { name: "Pipeline", exact: true }).click();
  await page.getByRole("link", { name: /^Grabar\s*1$/ }).click();
  const row = page.getByRole("link", { name: new RegExp(title) });
  await expect(row).toContainText(`Grabar ${formatShortDay(hoy)}`);

  await ir(page, "Hoy");
  const today = seccion(page, "Contenido");
  await expect(today).toContainText(`Grabar · ${title}`);
  await expect(today).toContainText("Hoy · Tutorial");
});
