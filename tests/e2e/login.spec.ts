// Login y redirecciones (CA-55 a CA-58).
import { expect, test } from "@playwright/test";
import { OWNER } from "./support/users";

test.describe("sin sesión", () => {
  for (const path of ["/", "/estudios", "/gym"]) {
    test(`${path} lleva a /login (CA-55)`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByLabel("Email")).toBeVisible();
      await expect(page.getByLabel("Contraseña")).toBeVisible();
    });
  }

  test("entra con email y contraseña (CA-56)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(OWNER.email);
    await page.getByLabel("Contraseña").fill(OWNER.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("navigation", { name: "Navegación principal" }).filter({ visible: true })).toBeVisible();
  });

  test("con contraseña incorrecta se queda en /login (CA-57)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(OWNER.email);
    await page.getByLabel("Contraseña").fill("no-es-esta");
    await page.getByRole("button", { name: "Entrar" }).click();
    // El anunciador de rutas de Next también es role=alert (vacío): se busca el que tiene texto.
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Email o contraseña incorrectos");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("con sesión", () => {
  test.use({ storageState: OWNER.state });

  test("/login lleva a / (CA-58)", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL("/");
  });
});
