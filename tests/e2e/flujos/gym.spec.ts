// Gym: rutina, entreno en directo y el siguiente con el peso de la última vez (CA-27 a CA-30),
// y las series personalizadas (spec 009, CA-12 a CA-14).
import { WEEKDAY_SHORT, weekdayMonday } from "../support/fechas";
import { expect, ir, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("rutina → entreno en directo → salir sin terminar → terminar y repetir (CA-27 a CA-30)", async ({ page, hoy }) => {
  const routine = unique("Pierna");
  const exercise = unique("Sentadilla");
  const day = WEEKDAY_SHORT[weekdayMonday(hoy)];

  await page.goto("/gym/rutinas");
  await page.getByRole("button", { name: "Nueva rutina" }).click();
  const form = sheet(page, "Nueva rutina");
  await form.getByLabel("Nombre").fill(routine);
  await pastilla(form, day);
  await form.getByRole("button", { name: "Crear" }).click();
  const card = seccion(page, routine);
  await expect(card).toContainText(day);
  await card.getByRole("button", { name: "Añadir ejercicio" }).click();
  const add = sheet(page, `Añadir a ${routine}`);
  await add.getByLabel("Ejercicio").fill(exercise);
  // La hoja empieza con tres series de 8: se queda con dos de 5.
  await add.getByRole("button", { name: "Quitar serie 3" }).click();
  await add.getByLabel("Repeticiones, serie 1").fill("5");
  await add.getByLabel("Repeticiones, serie 2").fill("5");
  await add.getByRole("button", { name: "Añadir" }).click();
  await expect(card).toContainText(exercise);
  await expect(card).toContainText("2 × 5");

  await page.getByRole("link", { name: "Entreno", exact: true }).click();
  const due = seccion(page, "Hoy toca");
  await expect(due).toContainText(routine);
  await expect(due).toContainText("1 ejercicio");

  // CA-28: cada serie se guarda al marcarla.
  await due.getByRole("button", { name: "Empezar entreno" }).click();
  await expect(page).toHaveURL(/\/gym\/entreno\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: routine })).toBeVisible();
  await expect(page.getByText("Entreno en curso").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("0 de 2 series")).toBeVisible();
  const kilos = page.getByLabel("Kilos, serie 1");
  const mark = page.getByRole("button", { name: "Marcar serie 1" });
  await expect(page.getByLabel("Repeticiones, serie 1")).toHaveValue("5");
  await kilos.fill("100");
  await mark.click();
  await expect(page.getByText("1 de 2 series")).toBeVisible();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(kilos).toHaveValue("100");
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 de 2 series")).toBeVisible();

  // CA-29: al salir se ve, sin recargar, lo que se guardó. Se marca otra serie para tener un cambio.
  await page.getByLabel("Kilos, serie 2").fill("90");
  await page.getByRole("button", { name: "Marcar serie 2" }).click();
  await expect(page.getByText("2 de 2 series")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("main").getByRole("link", { name: "Gym", exact: true }).filter({ visible: true }).click();
  await expect(seccion(page, "Entreno en curso").getByRole("link", { name: "Seguir entrenando" })).toBeVisible();
  const records = seccion(page, "Récords personales");
  await expect(records).toContainText(exercise);
  await expect(records).toContainText("100 × 5 · 1RM estimado");
  await expect(records).toContainText(/117\skg/);
  await ir(page, "Hoy");
  await expect(page.getByRole("link", { name: /Entreno en curso/ })).toBeVisible();

  // CA-30: terminar y empezar otro con el peso de la última vez.
  await ir(page, "Gym");
  await page.getByRole("link", { name: "Seguir entrenando" }).click();
  await page.getByRole("button", { name: "Terminar entreno" }).click();
  await expect(page).toHaveURL("/gym");
  await expect(due).toContainText(routine);
  await due.getByRole("button", { name: "Empezar entreno" }).click();
  await expect(page).toHaveURL(/\/gym\/entreno\/[0-9a-f-]{36}$/);
  await expect(kilos.filter({ visible: true })).toHaveValue("100");
  await expect(page.getByText("100 × 5").filter({ visible: true })).toBeVisible();
});

/** Una rutina con un ejercicio y su plan: cada fila es [kg, repeticiones]. */
async function sembrarRutina(sembrar: (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>, routine: string, exercise: string, plan: Array<[number | null, string]>) {
  const r = await sembrar("routines", { name: routine });
  const e = await sembrar("exercises", { name: exercise });
  const item = await sembrar("routine_exercises", { routine_id: r.id, exercise_id: e.id });
  for (const [i, [weight_kg, reps]] of plan.entries()) await sembrar("routine_sets", { routine_exercise_id: item.id, set_no: i + 1, weight_kg, reps });
}

test("el plan de un ejercicio se ve serie a serie y se edita: cambiar, quitar y añadir series (CA-12)", async ({ page, sembrar }) => {
  const routine = unique("Torso");
  const exercise = unique("Press");
  await sembrarRutina(sembrar, routine, exercise, [[60, "10"], [65, "8"], [70, "6"]]);

  await page.goto("/gym/rutinas");
  const card = seccion(page, routine);
  await expect(card).toContainText("3 series · 60 × 10, 65 × 8, 70 × 6");

  await card.getByRole("button", { name: `Editar ${exercise}` }).click();
  const edit = sheet(page, `Editar ${exercise}`);
  await edit.getByRole("button", { name: "Quitar serie 2" }).click();
  await edit.getByRole("button", { name: "Serie", exact: true }).click(); // copia la última (70 × 6)
  await edit.getByLabel("Repeticiones, serie 3").fill("5");
  await edit.getByRole("button", { name: "Guardar" }).click();
  await expect(card).toContainText("3 series · 60 × 10, 70 × 6, 70 × 5");

  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(card).toContainText("3 series · 60 × 10, 70 × 6, 70 × 5");
});

test("entreno con el plan: apuntar el peso de cada serie, añadir, quitar y cambiar el tipo (CA-13, CA-14)", async ({ page, sembrar }) => {
  const routine = unique("Pecho");
  const exercise = unique("Aperturas");
  await sembrarRutina(sembrar, routine, exercise, [[60, "10"], [65, "6-8"]]);

  await page.goto("/gym/rutinas");
  await seccion(page, routine).getByRole("button", { name: "Empezar ahora" }).click();
  await expect(page).toHaveURL(/\/gym\/entreno\/[0-9a-f-]{36}$/);

  // Sale con el plan: peso y repeticiones de cada serie y el objetivo de la segunda.
  await expect(page.getByLabel("Kilos, serie 1")).toHaveValue("60");
  await expect(page.getByLabel("Repeticiones, serie 1")).toHaveValue("10");
  await expect(page.getByLabel("Kilos, serie 2")).toHaveValue("65");
  await expect(page.getByText("Obj. 6-8")).toBeVisible();

  // CA-13: el peso de cada serie se apunta y persiste.
  await page.getByLabel("Kilos, serie 2").fill("67.5");
  await page.getByRole("button", { name: "Marcar serie 2" }).click();
  await expect(page.getByText("1 de 2 series")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByLabel("Kilos, serie 2")).toHaveValue("67.5");
  await expect(page.getByRole("button", { name: "Marcar serie 2" })).toHaveAttribute("aria-pressed", "true");

  // CA-14: añadir una serie (copia la última), pasarla a calentamiento y quitar la primera.
  await page.getByRole("button", { name: "+ Añadir serie" }).click();
  await expect(page.getByLabel("Kilos, serie 3")).toHaveValue("67.5");
  await page.getByRole("button", { name: /^Serie 3: normal/ }).click();
  await expect(page.getByRole("button", { name: /^Serie 3: calentamiento/ })).toHaveText("C");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Quitar serie 1" }).click();
  await expect(page.getByText("1 de 2 series")).toBeVisible();
  await expect(page.getByLabel("Kilos, serie 1")).toHaveValue("67.5");
  await expect(page.getByRole("button", { name: /^Serie 2: calentamiento/ })).toBeVisible();

  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByText("1 de 2 series")).toBeVisible();
  await expect(page.getByLabel("Kilos, serie 1")).toHaveValue("67.5");
  await expect(page.getByRole("button", { name: /^Serie 2: calentamiento/ })).toBeVisible();
});
