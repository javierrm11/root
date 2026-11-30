// Objetivos: conectados a una asignatura y manuales (CA-31 a CA-33).
import { abrirTema, alerta, cifra, expect, ir, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("un objetivo de dominio se actualiza solo (CA-31)", async ({ page, sembrar }) => {
  const name = unique("Física");
  const goal = unique("Dominar Física");
  const subject = await sembrar("subjects", { name });
  await sembrar("topics", { subject_id: subject.id, title: "Cinemática", position: 0 });
  await sembrar("topics", { subject_id: subject.id, title: "Dinámica", position: 1 });

  await page.goto("/objetivos");
  await page.getByRole("button", { name: "Nuevo objetivo" }).click();
  const form = sheet(page, "Nuevo objetivo");
  await form.getByLabel("Objetivo").fill(goal);
  await form.getByLabel("Cómo se mide").selectOption({ label: "Dominio de una asignatura (%)" });
  await form.getByLabel("Asignatura o ejercicio").selectOption({ label: `Asignatura · ${name}` });
  await form.getByLabel("Meta").fill("100");
  await form.getByRole("button", { name: "Crear" }).click();
  const card = page.locator("section").filter({ hasText: goal }).filter({ visible: true });
  await expect(card).toContainText("0 %");
  await expect(card).toContainText("0 / 100 %");
  await expect(card).toContainText(`Dominio de una asignatura (%) · ${name}`);

  await ir(page, "Estudios");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  const topic = await abrirTema(page, "Cinemática");
  await topic.getByText("Dominio 0/5").click();
  await topic.getByRole("button", { name: "Dominio 5", exact: true }).click();
  await expect(page.locator("header").filter({ visible: true }).last()).toContainText("Dominio 50 %");

  await ir(page, "Hoy");
  await expect(seccion(page, "Objetivos del trimestre")).toContainText(goal);
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await sheet(page, "Tu panel").getByRole("link", { name: /Objetivos del trimestre/ }).click();
  await expect(card).toContainText("50 %");
  await expect(card).toContainText("50 / 100 %");
});

test("un objetivo manual y la validación del conectado (CA-32, CA-33)", async ({ page }) => {
  const goal = unique("Publicar 10");
  await page.goto("/objetivos");
  await page.getByRole("button", { name: "Nuevo objetivo" }).click();
  const form = sheet(page, "Nuevo objetivo");
  await form.getByLabel("Objetivo").fill(unique("Récord"));
  await form.getByLabel("Cómo se mide").selectOption({ label: "Récord de un ejercicio (kg)" });
  await form.getByLabel("Meta").fill("100");
  await form.getByRole("button", { name: "Crear" }).click();
  await expect(alerta(form)).toHaveText("Elige la asignatura o el ejercicio");
  await expect(form).toBeVisible();

  await form.getByLabel("Cómo se mide").selectOption({ label: "Lo actualizo a mano" });
  await form.getByLabel("Objetivo").fill(goal);
  await form.getByLabel("Meta").fill("10");
  await form.getByRole("button", { name: "Crear" }).click();
  await expect(form).toBeHidden();
  await page.getByLabel("Nuevo valor…").fill("4");
  await page.getByRole("button", { name: "Añadir", exact: true }).click();
  const check = async () => {
    const card = page.locator("section").filter({ hasText: goal }).filter({ visible: true });
    await expect(card).toContainText("4 / 10");
    await expect(card).toContainText("40 %");
    await expect(cifra(page, "De media")).toContainText("40 %");
    await expect(cifra(page, "Activos")).toContainText("1");
  };
  await check();
  await page.reload();
  await check();
});
