// «Pedir a Claude» copia el mensaje (spec 001, CA-3). Solo Chromium deja leer el portapapeles.
import { ideaReviewPrompt } from "../../src/features/proyectos/logic";
import { expect, test } from "./support/fixtures";
import { unique } from "./support/seed";

test("copia el mensaje exacto de la idea", async ({ page, context, sembrar, browserName }) => {
  test.skip(browserName !== "chromium", "WebKit no deja leer el portapapeles");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const title = unique("Idea");
  const idea = await sembrar("ideas", { title });

  await page.goto("/proyectos/ideas");
  const card = page.locator("details").filter({ hasText: title });
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Pedir a Claude" }).click();
  await expect(card.getByRole("button", { name: "Copiado" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(ideaReviewPrompt({ id: idea.id, title }));
});
