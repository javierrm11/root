// Gym: rutina, entreno en directo y el siguiente con el peso de la última vez (CA-27 a CA-30).
import { WEEKDAY_SHORT, weekdayMonday } from "../support/fechas";
import { expect, ir, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("rutina → entreno en directo → salir sin terminar → terminar y repetir (CA-27 a CA-30)", async ({ page, hoy }) => {
  const routine = unique("Pierna");
  const exercise = unique("Sentadilla");
  const day = WEEKDAY_SHORT[weekdayMonday(hoy)];

  await page.goto("/gym/rutinas");
  await page.getByRole("button", { name: "Nueva rutina" }).click();
  const form = sheet(page, "Nueva rutina");
  await form.getByLabel("Nombre").fill(routine);
  await pastilla(form, day);
  await form.getByRole("button", { name: "Crear" }).click();
  const card = seccion(page, routine);
  await expect(card).toContainText(day);
  await card.getByRole("button", { name: "Añadir ejercicio" }).click();
  const add = sheet(page, `Añadir a ${routine}`);
  await add.getByLabel("Ejercicio").fill(exercise);
  await add.getByLabel("Series").fill("2");
  await add.getByLabel("Repeticiones").fill("5");
  await add.getByRole("button", { name: "Añadir" }).click();
  await expect(card).toContainText(exercise);
  await expect(card).toContainText("2 × 5");

  await page.getByRole("link", { name: "Entreno", exact: true }).click();
  const due = seccion(page, "Hoy toca");
  await expect(due).toContainText(routine);
  await expect(due).toContainText("1 ejercicio");

  // CA-28: cada serie se guarda al marcarla.
  await due.getByRole("button", { name: "Empezar entreno" }).click();
  await expect(page).toHaveURL(/\/gym\/entreno\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: routine })).toBeVisible();
  await expect(page.getByText("Entreno en curso").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("0 de 2 series")).toBeVisible();
  const kilos = page.getByLabel("Kilos, serie 1");
  const mark = page.getByRole("button", { name: "Marcar serie 1" });
  await expect(page.getByLabel("Repeticiones, serie 1")).toHaveValue("5");
  await kilos.fill("100");
  await mark.click();
  await expect(page.getByText("1 de 2 series")).toBeVisible();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(kilos).toHaveValue("100");
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 de 2 series")).toBeVisible();

  // CA-29: al salir se ve, sin recargar, lo que se guardó. Se marca otra serie para tener un cambio.
  await page.getByLabel("Kilos, serie 2").fill("90");
  await page.getByRole("button", { name: "Marcar serie 2" }).click();
  await expect(page.getByText("2 de 2 series")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("main").getByRole("link", { name: "Gym", exact: true }).filter({ visible: true }).click();
  await expect(seccion(page, "Entreno en curso").getByRole("link", { name: "Seguir entrenando" })).toBeVisible();
  const records = seccion(page, "Récords personales");
  await expect(records).toContainText(exercise);
  await expect(records).toContainText("100 × 5 · 1RM estimado");
  await expect(records).toContainText(/117\skg/);
  await ir(page, "Hoy");
  await expect(page.getByRole("link", { name: /Entreno en curso/ })).toBeVisible();

  // CA-30: terminar y empezar otro con el peso de la última vez.
  await ir(page, "Gym");
  await page.getByRole("link", { name: "Seguir entrenando" }).click();
  await page.getByRole("button", { name: "Terminar entreno" }).click();
  await expect(page).toHaveURL("/gym");
  await expect(due).toContainText(routine);
  await due.getByRole("button", { name: "Empezar entreno" }).click();
  await expect(page).toHaveURL(/\/gym\/entreno\/[0-9a-f-]{36}$/);
  await expect(kilos.filter({ visible: true })).toHaveValue("100");
  await expect(page.getByText("100 × 5").filter({ visible: true })).toBeVisible();
});
