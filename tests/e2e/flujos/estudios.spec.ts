// Estudios: asignatura, tema, examen, plan y subida de un boletín (CA-9 a CA-13 y CA-19).
import { admin, BUCKET } from "../support/e2e-user";
import { capitalize, formatLongDay } from "../support/fechas";
import { brote, abrirTema, expect, ir, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("asignatura → tema → dominio → examen, y su reflejo en Hoy (CA-9, CA-10, CA-11)", async ({ page, dia }) => {
  const name = unique("Álgebra");
  const topic = unique("Matrices");

  await ir(page, "Estudios");
  await page.getByRole("button", { name: "Añadir asignatura" }).click();
  await sheet(page, "Nueva asignatura").getByLabel("Nombre").fill(name);
  await sheet(page, "Nueva asignatura").getByRole("button", { name: "Crear" }).click();
  const link = page.getByRole("link", { name: new RegExp(name) });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.getByRole("tab", { name: "+ Tema" }).click();
  await page.getByLabel("Nuevo tema…").fill(topic);
  await page.getByRole("button", { name: "Añadir", exact: true }).filter({ visible: true }).click();
  let item = await abrirTema(page, topic);

  await item.getByText("Dominio 0/5").click();
  await item.getByRole("button", { name: "Dominio 3", exact: true }).click();
  const expectMastery = async () => {
    item = await abrirTema(page, topic);
    await expect(item.getByRole("group", { name: "Dominio 3 de 5" })).toBeAttached();
    await expect(page.locator("header").filter({ visible: true }).last()).toContainText("Dominio 60 %");
  };
  await expectMastery();
  await page.reload();
  await expectMastery();

  await page.getByRole("link", { name: "Asignaturas" }).click();
  await expect(link).toContainText("60 %");
  await expect(link).toContainText("1 tema");
  await link.click();

  await page.getByRole("tab", { name: "Exámenes", exact: true }).filter({ visible: true }).last().click();
  await seccion(page, "Exámenes").getByRole("button", { name: "Añadir examen" }).click();
  const exam = sheet(page, "Nuevo examen");
  await pastilla(exam, "Parcial");
  await exam.getByLabel("Fecha").fill(dia(10));
  await exam.getByRole("button", { name: "Guardar" }).click();
  await expect(seccion(page, "Exámenes")).toContainText(`Parcial · ${name}`);
  await expect(seccion(page, "Exámenes")).toContainText("10 d");
  await expect(page.locator("header").filter({ visible: true }).last()).toContainText(/10\s*días para el parcial/);

  await ir(page, "Hoy");
  const widget = page.getByRole("link", { name: /Próximo examen/ });
  await expect(widget).toContainText(`${name} · Parcial`);
  await expect(widget).toContainText(/10\s*días/);
});

test("la tarea de hoy sale en Hoy, se marca y queda hecha en el plan (CA-12)", async ({ page, hoy }) => {
  const title = unique("Repasar gradiente");
  await page.goto("/estudios/plan");
  await page.getByRole("button", { name: "Añadir", exact: true }).click();
  const form = sheet(page, "Nueva tarea del plan");
  await form.getByLabel("Qué hay que hacer").fill(title);
  await expect(form.getByLabel("Día")).toHaveValue(hoy);
  await form.getByRole("button", { name: "Guardar" }).click();
  const today = seccion(page, `Hoy, ${formatLongDay(hoy)}`);
  await expect(today).toContainText(title);
  await expect(today).toContainText("0/1");

  await ir(page, "Hoy");
  await expect(brote(page)).toContainText(`Hoy toca ${title}.`);
  const plan = seccion(page, "Tu plan de hoy");
  await expect(plan.getByRole("link", { name: "0 de 1" })).toBeVisible();
  await plan.getByRole("button", { name: new RegExp(title) }).click();
  await expect(plan.getByRole("link", { name: "1 de 1" })).toBeVisible();
  await expect(brote(page)).toContainText("¡Plan de hoy completado!");

  await ir(page, "Estudios");
  await page.getByRole("link", { name: "Plan", exact: true }).click();
  await expect(today).toContainText("1/1");
  await page.reload();
  await expect(today).toContainText("1/1");
});

test("reorganizar mueve a hoy lo atrasado (CA-13)", async ({ page, sembrar, hoy, dia }) => {
  const title = unique("Atrasada");
  await sembrar("study_tasks", { day: dia(-1), title });
  await page.goto("/estudios/plan");
  await expect(seccion(page, "Atrasadas · 1")).toContainText(title);
  await page.getByRole("button", { name: "Reorganizar" }).click();
  const check = async () => {
    await expect(page.getByRole("heading", { name: /Atrasadas/ })).toHaveCount(0);
    await expect(seccion(page, `Hoy, ${formatLongDay(hoy)}`)).toContainText(title);
  };
  await check();
  await ir(page, "Hoy");
  await expect(page.getByText(capitalize(formatLongDay(hoy)))).toBeVisible();
  await expect(page.getByText(/tarea atrasada/)).toHaveCount(0);
  await ir(page, "Estudios");
  await page.getByRole("link", { name: "Plan", exact: true }).click();
  await check();
});

test("subir un boletín a un tema, cambiar su estado y borrarlo (CA-19)", async ({ page, sembrar, usuario }) => {
  const subject = await sembrar("subjects", { name: unique("Cálculo") });
  const topic = unique("Gradiente");
  await sembrar("topics", { subject_id: subject.id, title: topic });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const abrirArchivos = async () => {
    const panel = await abrirTema(page, topic);
    await panel.getByRole("tab", { name: /^Archivos/ }).click();
    return panel;
  };
  const item = await abrirArchivos();
  await item.getByRole("button", { name: "Subir PDF o boletín" }).click();
  const form = sheet(page, "Subir al tema");
  await pastilla(form, "Boletín");
  await form.getByLabel("Archivo").setInputFiles("tests/e2e/fixtures/boletin.pdf");
  await form.getByRole("button", { name: "Subir" }).click();
  await expect(form).toBeHidden();

  const status = item.getByRole("button", { name: "Cambiar estado del boletín" });
  await expect(item.getByText("boletin.pdf")).toBeVisible();
  await expect(status).toHaveText("Pendiente");
  await status.click();
  await expect(status).toHaveText("En curso");

  // El texto se saca después de responder (after()): se recarga hasta que aparece.
  await expect(async () => {
    await page.reload();
    await abrirArchivos();
    await expect(item.getByRole("button", { name: "Leer para Claude" })).toHaveCount(0, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(status).toHaveText("En curso");

  await item.getByRole("button", { name: "Borrar archivo" }).click();
  await expect(item.getByText("boletin.pdf")).toHaveCount(0);
  const { data } = await admin().storage.from(BUCKET).list(`${usuario.id}/subjects/${subject.id}`);
  expect(data).toEqual([]);
});
