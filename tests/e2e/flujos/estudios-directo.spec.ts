// Estudios en directo: tanda de práctica (CA-16 a CA-18) y adiós a las flashcards (spec 008).
import { expect, seccion, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("las flashcards ya no existen: sin pestaña y con la dirección vieja «no encontrada» (CA-1, CA-2)", async ({ page, sembrar }) => {
  const subject = await sembrar("subjects", { name: unique("Redes") });
  await page.goto("/estudios");
  const tabs = page.getByRole("navigation", { name: "Secciones de estudios" }).filter({ visible: true });
  await expect(tabs.getByRole("link", { name: "Plan" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Flashcards" })).toHaveCount(0);

  for (const url of ["/estudios/flashcards", `/estudios/repasar/${subject.id}`]) {
    const response = await page.goto(url);
    expect(response?.status()).toBe(404);
  }
});

test("tanda de práctica: guarda a medias, suspende y domina (CA-16, CA-17, CA-18)", async ({ page, sembrar }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });
  const type = await sembrar("exercise_types", { topic_id: topic.id, name: unique("Kruskal") });
  const createSet = async (label: string) => {
    const set = await sembrar("practice_sets", { exercise_type_id: type.id, mode: "test" });
    for (const position of [0, 1]) {
      await sembrar("practice_items", {
        set_id: set.id,
        position,
        question: `${label} pregunta ${position + 1}`,
        options: ["Opción mala", "Opción buena", "Otra mala"],
        correct_option: 1,
        solution: "La buena",
      });
    }
    return set;
  };
  const passing = await createSet("Primera");
  const failing = await createSet("Segunda");
  const option = (text: string) => page.getByRole("button", { name: new RegExp(text) });

  // CA-16: la respuesta se guarda sin refrescar.
  await page.goto(`/estudios/practica/${passing.id}`);
  await expect(page.getByText("Ejercicio 1 de 2")).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/estudios/practica/"));
  await option("Opción buena").click();
  await expect(option("Opción buena")).toBeDisabled();
  await expect(page.getByText("1 respondido", { exact: true })).toBeVisible();
  await (await saved).finished();
  await page.reload();
  await expect(page.getByText("Ejercicio 2 de 2")).toBeVisible();
  await expect(page.getByText("1 respondido", { exact: true })).toBeVisible();

  // CA-17: suspender.
  await page.goto(`/estudios/practica/${failing.id}`);
  await option("Opción mala").click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await option("Otra mala").click();
  await page.getByRole("button", { name: "Terminar" }).click();
  await expect(page.getByText("0/2")).toBeVisible();
  await expect(page.getByText("Necesitas 2 para dominarlo")).toBeVisible();
  await expect(page.getByText(/Repasa la guía/)).toBeVisible();
  await page.getByRole("link", { name: "Ver la guía" }).click();
  const state = (label: string) => page.getByRole("group", { name: "Estado" }).getByRole("button", { name: label });
  await expect(state("Practicando")).toHaveAttribute("aria-pressed", "true");
  const sets = seccion(page, "Tandas");
  const openSets = () => page.getByRole("tab", { name: /^Tandas/ }).filter({ visible: true }).click();
  await openSets();
  await expect(sets).toContainText("0/2");

  // CA-18: aprobar la primera.
  await page.waitForLoadState("networkidle"); // el refresco al salir de la tanda, ya terminado
  await page.goto(`/estudios/practica/${passing.id}`);
  await option("Opción buena").click();
  await page.getByRole("button", { name: "Terminar" }).click();
  const summary = async () => {
    await expect(page.getByText("2/2")).toBeVisible();
    await expect(page.getByText("¡Dominado!")).toBeVisible();
  };
  await summary();
  await expect(page.getByText("Tipo de ejercicio dominado. Has dominado todos los tipos del tema.")).toBeVisible();
  await page.getByRole("link", { name: "Ver la guía" }).click();
  await expect(state("Dominado")).toHaveAttribute("aria-pressed", "true");
  await openSets();
  await expect(sets).toContainText("2/2");
  await page.goto(`/estudios/practica/${passing.id}`);
  await summary();
});
