// Hoy: captura rápida y bandeja, hábitos y agenda (CA-4 a CA-8).
import { alerta, expect, ir, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("captura rápida → bandeja → clasificar y borrar (CA-4, CA-5, CA-6)", async ({ page }) => {
  const first = unique("Idea capturada");
  const second = unique("Nota para borrar");
  const capture = async (content: string) => {
    await page.getByRole("button", { name: "Captura rápida" }).filter({ visible: true }).click();
    const dialog = sheet(page, "Captura rápida");
    await dialog.getByLabel("Qué quieres apuntar").fill(content);
    await pastilla(dialog, "Idea");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    return dialog;
  };

  const empty = await capture("   ");
  await expect(alerta(empty)).toHaveText("Escribe algo");
  await empty.getByRole("button", { name: "Cancelar" }).click();

  await expect(await capture(first)).toBeHidden();
  await expect(await capture(second)).toBeHidden();

  await page.getByRole("button", { name: "Abrir menú" }).click();
  await sheet(page, "Tu panel").getByRole("link", { name: /Bandeja de entrada/ }).click();
  await expect(page).toHaveURL("/bandeja");
  const row = (text: string) => page.getByText(text, { exact: true }).locator("xpath=ancestor::div[.//button][1]");
  await expect(row(first)).toContainText("Idea");
  await expect(page.getByRole("button", { name: "Marcar como clasificado" })).toHaveCount(2);
  await page.reload();
  await expect(page.getByText(first)).toBeVisible();

  await row(first).getByRole("button", { name: "Marcar como clasificado" }).click();
  await expect(page.getByText(first)).toHaveCount(0);
  await row(second).getByRole("button", { name: "Borrar" }).click();
  await expect(page.getByText("Bandeja vacía")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Bandeja vacía")).toBeVisible();
});

test("un hábito nuevo se marca en Hoy y suma racha (CA-7)", async ({ page }) => {
  const name = unique("Leer");
  await page.goto("/habitos");
  await page.getByLabel("Nuevo hábito…").fill(name);
  await page.getByRole("button", { name: "Añadir" }).click();
  await expect(page.getByText(name)).toBeVisible();

  await ir(page, "Hoy");
  const habits = seccion(page, "Hábitos");
  const check = habits.getByRole("button", { name });
  const widget = (label: string) => page.getByRole("link", { name: new RegExp(`${label}$`) });
  const expectDone = async (done: boolean) => {
    await expect(check).toHaveAttribute("aria-pressed", String(done));
    await expect(habits.getByRole("link", { name: `${done ? 1 : 0} de 1` })).toBeVisible();
    await expect(widget("Hábitos de hoy")).toContainText(done ? "1/1" : "0/1");
    await expect(widget("Racha")).toContainText(done ? "1 día" : "0 días");
  };

  await expectDone(false);
  await check.click();
  await expectDone(true);
  await page.reload();
  await expectDone(true);
  await check.click();
  await expectDone(false);
});

test("un bloque de agenda se crea, se marca y se quita (CA-8)", async ({ page, hoy }) => {
  const title = unique("Pierna");
  const agenda = seccion(page, "Agenda");
  await agenda.getByRole("button", { name: "Añadir" }).click();
  const dialog = sheet(page, "Nuevo bloque");
  await expect(dialog.getByLabel("Día")).toHaveValue(hoy);
  await dialog.getByLabel("Qué vas a hacer").fill(title);
  await dialog.getByLabel("Empieza").fill("09:00");
  await dialog.getByLabel("Termina").fill("10:00");
  await pastilla(dialog, "Gym");
  await dialog.getByRole("button", { name: "Guardar" }).click();

  const block = agenda.getByRole("button", { name: new RegExp(title) });
  await expect(block).toContainText("Gym");
  await expect(agenda.getByText("09:00")).toBeVisible();
  await block.click();
  await expect(block).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(block).toHaveAttribute("aria-pressed", "true");

  await agenda.getByRole("button", { name: "Quitar bloque" }).click();
  await expect(agenda.getByText(/Nada con hora para hoy/)).toBeVisible();
  await page.reload();
  await expect(agenda.getByText(/Nada con hora para hoy/)).toBeVisible();
});
