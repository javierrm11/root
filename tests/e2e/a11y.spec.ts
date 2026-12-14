// Accesibilidad con axe (CA-62, DP-3): fallan las violaciones `critical`; las `serious` se informan.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { OWNER } from "./support/users";

async function audit(page: import("@playwright/test").Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === "serious");
  if (serious.length) {
    test.info().annotations.push({ type: "axe serious", description: serious.map((v) => `${v.id} (${v.nodes.length})`).join(", ") });
  }
  return violations.filter((v) => v.impact === "critical").map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

test("/login sin violaciones críticas", async ({ page }) => {
  expect(await audit(page, "/login")).toEqual([]);
});

test.describe("con sesión", () => {
  test.use({ storageState: OWNER.state });

  for (const path of ["/", "/estudios", "/proyectos", "/contenido", "/gym", "/calendario", "/empleo/curriculum", "/empleo/ofertas"]) {
    test(`${path} sin violaciones críticas`, async ({ page }) => {
      expect(await audit(page, path)).toEqual([]);
    });
  }
});
