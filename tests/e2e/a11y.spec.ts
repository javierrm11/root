// Accesibilidad con axe (CA-62, DP-3): fallan las violaciones `critical`; las `serious` se informan.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { todayISO } from "./support/fechas";
import { seed, unseed, unique } from "./support/seed";
import { OWNER } from "./support/users";

async function audit(page: import("@playwright/test").Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return criticals(page);
}

/** Pasa axe a lo que se ve ahora en la página y devuelve las violaciones críticas (las serious se anotan). */
async function criticals(page: import("@playwright/test").Page) {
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

// Spec 017: la lista con ofertas (etiquetas de antigüedad, «Correo listo», pastillas de antigüedad y orden) y la ficha con
// sus pestañas «Correo» y «Mi CV» con datos (el estado vacío ya se audita arriba).
test.describe("con sesión y ofertas con datos", () => {
  test.use({ storageState: OWNER.state });

  test("/empleo/ofertas con ofertas, la pestaña Correo y la pestaña Mi CV sin violaciones críticas @a11y", async ({ page }) => {
    const title = unique("Backend en Acme");
    const offer = await seed(OWNER, "job_offers", {
      title,
      company: "Acme Labs",
      source: "correo",
      dedupe_key: unique("a11y"),
      posted_on: todayISO(),
      email_to: "rrhh@acme-labs.com",
      email_subject: "Candidatura: Backend en Acme Labs",
      email_body: "Hola Laura,\n\nMe interesa el puesto.\n\nAdjunto mi CV.",
      email_at: new Date().toISOString(),
      cv_text: "## Experiencia\n\n- Desarrolladora backend en Ñandú Software",
      cv_letter: "Hola, me interesa el puesto.",
      cv_at: new Date().toISOString(),
    });
    try {
      expect(await audit(page, "/empleo/ofertas"), "la lista").toEqual([]);

      await page.goto(`/empleo/oferta/${offer.id}`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("tab", { name: "Correo", exact: true }).click();
      expect(await criticals(page), "pestaña Correo").toEqual([]);
      await page.getByRole("tab", { name: "Mi CV", exact: true }).click();
      expect(await criticals(page), "pestaña Mi CV").toEqual([]);
    } finally {
      await unseed(OWNER, "job_offers", [offer.id]);
    }
  });
});
