// Smoke de las pantallas principales y siembra de datos (CA-59, CA-60).
import { expect, test } from "@playwright/test";
import { seed, unique, unseed } from "./support/seed";
import { OWNER, PAREJA } from "./support/users";

const SCREENS = ["/", "/estudios", "/proyectos", "/contenido", "/gym", "/calendario"];
/** Las cinco entradas de nav-config: su enlace debe quedar marcado como la página actual. */
const IN_NAV = new Set(["/", "/estudios", "/proyectos", "/contenido", "/gym"]);

test.describe("pantallas principales (CA-59)", () => {
  test.use({ storageState: OWNER.state });

  for (const path of SCREENS) {
    test(`${path} carga sin errores`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(path);
      expect(response?.status()).toBeLessThan(400);
      await page.waitForLoadState("networkidle");
      await expect(page.getByText("Algo ha fallado")).toHaveCount(0);
      if (IN_NAV.has(path)) {
        const nav = page.getByRole("navigation", { name: "Navegación principal" }).filter({ visible: true });
        await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("href", path);
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe("siembra de datos (CA-60)", () => {
  test("lo sembrado para el dueño no lo ve la pareja", async ({ browser }) => {
    const name = unique("Asignatura e2e");
    const subject = await seed(OWNER, "subjects", { name });
    try {
      for (const [user, visible] of [
        [OWNER, 1],
        [PAREJA, 0],
      ] as const) {
        const context = await browser.newContext({ storageState: user.state });
        const page = await context.newPage();
        await page.goto("/estudios");
        await expect(page.getByText(name)).toHaveCount(visible);
        await context.close();
      }
    } finally {
      await unseed(OWNER, "subjects", [subject.id]);
    }
  });
});
