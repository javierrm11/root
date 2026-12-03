// Temas de cada examen (spec 010): se marcan al crear o editar el examen, la fila los enseña,
// y en la pestaña Exámenes las pastillas siguen a la asignatura elegida.
import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";
import { expect, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

/** Las pastillas «Temas que entran» de un formulario de examen. */
const temas = (form: Locator) => form.getByRole("group", { name: "Temas que entran" });

test("CA-16: crear un examen con 2 de 3 temas y luego desmarcarlos: la fila enseña sus títulos y después «Todos los temas»", async ({
  page,
  sembrar,
  dia,
}) => {
  const name = unique("Álgebra");
  const subject = await sembrar("subjects", { name });
  const [t1, t2, t3] = [unique("Matrices"), unique("Determinantes"), unique("Espacios")];
  for (const [position, title] of [t1, t2, t3].entries()) await sembrar("topics", { subject_id: subject.id, title, position });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  await page.getByRole("tab", { name: "Exámenes", exact: true }).filter({ visible: true }).last().click();
  const exams = seccion(page, "Exámenes");
  await exams.getByRole("button", { name: "Añadir examen" }).click();
  const create = sheet(page, "Nuevo examen");
  await expect(create.getByText("Sin marcar ninguno, entran todos")).toBeVisible();
  for (const title of [t1, t2, t3]) await expect(temas(create).getByRole("checkbox", { name: title })).not.toBeChecked();
  await pastilla(create, "Parcial");
  await create.getByLabel("Fecha").fill(dia(10));
  await pastilla(temas(create), t1);
  await pastilla(temas(create), t2);
  await create.getByRole("button", { name: "Guardar" }).click();
  await expect(create).toBeHidden();

  const showsTwo = async () => {
    await expect(exams).toContainText(`${t1}, ${t2}`);
    await expect(exams).not.toContainText(t3);
    await expect(exams).not.toContainText("Todos los temas");
  };
  await showsTwo();
  await page.reload();
  await page.getByRole("tab", { name: "Exámenes", exact: true }).filter({ visible: true }).last().click();
  await showsTwo();

  // Editar: salen marcados los dos; se desmarcan y se guarda.
  await exams.getByText(`Parcial · ${name}`).click();
  await exams.getByRole("button", { name: "Editar" }).click();
  const edit = sheet(page, "Editar examen");
  await expect(temas(edit).getByRole("checkbox", { name: t1 })).toBeChecked();
  await expect(temas(edit).getByRole("checkbox", { name: t2 })).toBeChecked();
  await expect(temas(edit).getByRole("checkbox", { name: t3 })).not.toBeChecked();
  await pastilla(temas(edit), t1);
  await pastilla(temas(edit), t2);
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(edit).toBeHidden();

  const showsAll = async () => {
    await expect(exams).toContainText("Todos los temas");
    await expect(exams).not.toContainText(t1);
  };
  await showsAll();
  await page.reload();
  await page.getByRole("tab", { name: "Exámenes", exact: true }).filter({ visible: true }).last().click();
  await showsAll();
});

test("CA-17: en «Nuevo examen», al cambiar de asignatura las pastillas pasan a sus temas y se pierden las marcas", async ({ page, sembrar }) => {
  const [nameA, nameB, nameEmpty] = [unique("Física"), unique("Química"), unique("Biología")];
  const [a1, a2, b1, b2] = [unique("Cinemática"), unique("Dinámica"), unique("Enlaces"), unique("Moles")];
  const subjectA = await sembrar("subjects", { name: nameA });
  const subjectB = await sembrar("subjects", { name: nameB });
  await sembrar("subjects", { name: nameEmpty });
  await sembrar("topics", { subject_id: subjectA.id, title: a1, position: 0 });
  await sembrar("topics", { subject_id: subjectA.id, title: a2, position: 1 });
  await sembrar("topics", { subject_id: subjectB.id, title: b1, position: 0 });
  await sembrar("topics", { subject_id: subjectB.id, title: b2, position: 1 });

  await page.goto("/estudios/examenes");
  await seccion(page, "Próximos exámenes").getByRole("button", { name: "Añadir", exact: true }).click();
  const form = sheet(page, "Nuevo examen");
  const asignatura = form.getByLabel("Asignatura");
  const pill = (title: string) => temas(form).getByRole("checkbox", { name: title });

  await asignatura.selectOption({ label: nameA });
  await expect(pill(a1)).not.toBeChecked();
  await expect(pill(a2)).not.toBeChecked();
  await pastilla(temas(form), a1);
  await expect(pill(a1)).toBeChecked();

  await asignatura.selectOption({ label: nameB });
  await expect(pill(a1)).toHaveCount(0);
  await expect(pill(a2)).toHaveCount(0);
  await expect(pill(b1)).not.toBeChecked();
  await expect(pill(b2)).not.toBeChecked();

  await asignatura.selectOption({ label: nameA });
  await expect(pill(a1)).not.toBeChecked();
  await expect(pill(a2)).not.toBeChecked();

  // Una asignatura sin temas avisa de que entrarán todos los que se añadan.
  await asignatura.selectOption({ label: nameEmpty });
  await expect(form.getByText("Esta asignatura aún no tiene temas: entrarán todos los que añadas")).toBeVisible();
  await expect(form.getByRole("checkbox")).toHaveCount(0);
});

test("CA-17 @a11y: el formulario de examen con las pastillas de temas, sin violaciones críticas", async ({ page, sembrar }) => {
  const name = unique("Física");
  const subject = await sembrar("subjects", { name });
  await sembrar("topics", { subject_id: subject.id, title: unique("Cinemática"), position: 0 });

  await page.goto("/estudios/examenes");
  await seccion(page, "Próximos exámenes").getByRole("button", { name: "Añadir", exact: true }).click();
  const form = sheet(page, "Nuevo examen");
  await form.getByLabel("Asignatura").selectOption({ label: name });
  await expect(temas(form)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === "critical").map((v) => v.id)).toEqual([]);
});
