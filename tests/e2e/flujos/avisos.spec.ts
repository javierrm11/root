// Avisos: la campana, marcar como leídos y cancelar uno programado (CA-36).
import { expect, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("la campana cuenta lo no leído y se puede cancelar lo programado (CA-36)", async ({ page, sembrar }) => {
  const arrived = unique("Aviso llegado");
  const scheduled = unique("Aviso programado");
  await sembrar("notifications", { kind: "claude", title: arrived, send_at: new Date(Date.now() - 3_600_000).toISOString() });
  await sembrar("notifications", { kind: "claude", title: scheduled, send_at: new Date(Date.now() + 86_400_000).toISOString() });

  await page.goto("/");
  await page.getByRole("link", { name: "Avisos, 1 sin leer" }).click();
  await expect(page.getByRole("heading", { name: "1 sin leer" })).toBeVisible();
  await expect(page.getByText(arrived)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Programados" })).toBeVisible();
  await expect(page.getByText(scheduled)).toBeVisible();

  await page.getByRole("button", { name: "Marcar como leídos" }).click();
  await expect(page.getByRole("heading", { name: "Todo leído" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Hoy", exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole("link", { name: "Avisos", exact: true }).filter({ visible: true })).toBeVisible();

  await page.getByRole("link", { name: "Avisos", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Cancelar aviso" }).click();
  await expect(page.getByRole("heading", { name: "Programados" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Todo leído" })).toBeVisible();
  await expect(page.getByText(scheduled)).toHaveCount(0);
});
