// Inicia sesión como el dueño y como la pareja y guarda las sesiones para el resto de tests.
import { expect, test as setup } from "@playwright/test";
import { OWNER, PAREJA } from "./support/users";

for (const user of [OWNER, PAREJA]) {
  setup(`sesión de ${user.email}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Contraseña").fill(user.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL("/");
    await page.context().storageState({ path: user.state });
  });
}
