// Calendario global: un día con elementos de varias áreas y el filtro (CA-34, CA-35).
import { capitalize, formatLongDay } from "../support/fechas";
import { expect, seccion, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("un día junta todas las áreas y se puede filtrar (CA-34, CA-35)", async ({ page, sembrar, dia }) => {
  const day = dia(2);
  const name = unique("Estadística");
  const task = unique("Tarea");
  const block = unique("Bloque");
  const video = unique("Video");
  const invoice = unique("F");
  const subject = await sembrar("subjects", { name });
  await sembrar("exams", { subject_id: subject.id, exam_date: day, kind: "parcial" });
  await sembrar("study_tasks", { day, title: task });
  await sembrar("agenda_items", { day, title: block, category: "gym" });
  await sembrar("videos", { title: video, publish_date: day });
  await sembrar("invoices", { amount: 100, number: invoice, issue_date: dia(0), due_date: day, status: "emitida" });

  await page.goto(`/calendario?dia=${day}&mes=${day.slice(0, 7)}`);
  const list = seccion(page, capitalize(formatLongDay(day)));
  const exam = `Examen parcial de ${name}`;
  for (const title of [exam, task, block, `Publicar «${video}»`, `Vence la factura ${invoice}`]) {
    await expect(list.getByRole("link", { name: title })).toBeVisible();
  }
  await expect(page.locator(`a[aria-current="date"]`).filter({ visible: true })).toContainText(String(Number(day.slice(8))));

  const filter = page.getByRole("link", { name: /^Estudios\s*2$/ });
  await filter.click();
  await expect(page).toHaveURL(/area=estudios/);
  await expect(list.getByRole("link", { name: task })).toBeVisible();
  await expect(list.getByRole("link")).toHaveCount(2);
  await list.getByRole("link", { name: exam }).click();
  await expect(page).toHaveURL(`/estudios/asignatura/${subject.id}`);
});
