// «Pedir a Claude» (spec 006, CA-4 y CA-6): formulario, enlace y «Usados antes». No se abre Claude.
import { expect, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("pedir una tanda a medida y repetirla", async ({ page, sembrar }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });
  const type = await sembrar("exercise_types", { topic_id: topic.id, name: "Kruskal" });
  // Que el enlace no salga de la app durante el test.
  await page.context().route("https://claude.ai/**", (route) => route.fulfill({ body: "Claude" }));

  await page.goto(`/estudios/ejercicio/${type.id}`);
  await page.getByRole("tab", { name: "Practicar" }).click();
  const trigger = page.getByRole("button", { name: "Pedir a Claude" }).last();
  await trigger.click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  await form.getByLabel("Cuántos ejercicios").selectOption("10");
  await form.getByLabel("Algo más (opcional)").fill("sin pesos negativos");
  const open = form.getByRole("link", { name: "Abrir en Claude" });
  await expect(open).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=Con%20root/);
  await expect(open).toHaveAttribute("href", /sin%20pesos%20negativos/);
  await open.click();

  const used = form.getByRole("button", { name: /10 ejercicios · sin pesos negativos/ });
  await expect(used).toBeVisible();
  await form.getByLabel("Algo más (opcional)").fill("");
  await used.click();
  await expect(form.getByLabel("Algo más (opcional)")).toHaveValue("sin pesos negativos");
});
