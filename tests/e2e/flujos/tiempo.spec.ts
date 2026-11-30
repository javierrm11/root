// Tiempo de estudio en la app (spec 005, CA-3, CA-7 y CA-10).
import { cifra, expect, ir, seccion, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("estar en una asignatura cuenta, el cronómetro también, y se ve en Tiempo y en Hoy", async ({ page, sembrar, usuario }) => {
  const name = unique("Álgebra");
  const subject = await sembrar("subjects", { name });
  const seconds = async () =>
    ((await usuario.db.from("study_sessions").select("seconds").eq("source", "auto")).data ?? []).reduce((t, r) => t + r.seconds, 0);

  await page.goto(`/estudios/asignatura/${subject.id}`);
  await expect(page.getByText(/Hoy aquí: menos de 1 min/)).toBeVisible();
  await ir(page, "Estudios"); // al salir se manda lo contado
  await expect.poll(seconds).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Tiempo", exact: true }).click();
  await expect(cifra(page, "Hoy")).toContainText("menos de 1 min");
  await expect(seccion(page, "Últimos registros")).toContainText("Automático");

  await page.goto(`/estudios/asignatura/${subject.id}`);
  await seccion(page, "Tiempo de estudio").getByRole("button", { name: "Empezar a estudiar" }).click();
  await expect(page.getByText("Cronómetro en marcha")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.goto("/");
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Parar" }).click();
  await expect(page.getByRole("timer")).toHaveCount(0);
});
