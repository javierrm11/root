// Pestaña «Fórmulas» del tema (spec 014, CA-11 a CA-13): vacía, con fórmulas (añadir, editar, borrar) y el enlace
// del aviso (?tema=&apartado=formulas). Las rellena Claude por MCP o el usuario a mano.
import type { Locator, Page } from "@playwright/test";
import { abrirTema, expect, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

const TABS = ["Archivos", "Tipos", "Contenidos", "Resumen", "Fórmulas"];
const EMPTY = "Aún no hay fórmulas de este tema. Claude las saca de la teoría y los boletines del tema, o las añades tú a mano.";
const NO_FILES = "Sube antes la teoría en Archivos: es de donde las saca Claude.";

const apartados = (panel: Locator, title: string) => panel.getByRole("tablist", { name: `Apartados de ${title}`, exact: true });
const temas = (page: Page) => page.getByRole("tablist", { name: "Temas", exact: true });

/** Abre la pestaña «Fórmulas» del tema visible y devuelve su panel. */
async function abrirFormulas(panel: Locator) {
  await panel.getByRole("tab", { name: "Fórmulas", exact: true }).click();
  const formulas = panel.getByRole("tabpanel", { name: "Fórmulas", exact: true });
  await expect(formulas).toBeVisible();
  return formulas;
}

/** La hoja (<dialog>) que está abierta. */
const hoja = (page: Page) => page.getByRole("dialog").filter({ visible: true });

/** Guarda lo escrito en la hoja. */
const guardar = (dialog: Locator) => dialog.locator("button[type=submit]").click();

/** La tarjeta de una fórmula por su título: el ancestro más cercano que tiene botones (editar y borrar). */
const tarjeta = (scope: Locator, title: string) => scope.getByText(title, { exact: true }).first().locator("xpath=ancestor::*[.//button][1]");

test("CA-11: tema sin fórmulas ni archivos: pestaña tras Resumen, textos, «Pedir a Claude» y «Añadir fórmula»", async ({ page, sembrar }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const panel = await abrirTema(page, "Árboles");
  const tabs = apartados(panel, "Árboles");
  await expect(tabs.getByRole("tab")).toHaveText(TABS);
  await expect(tabs.getByRole("tab", { name: "Resumen", exact: true }).locator("xpath=following-sibling::*[1]")).toHaveText("Fórmulas");
  // Sigue abriéndose «Tipos» por defecto.
  await expect(tabs.getByRole("tab", { name: "Tipos", exact: true })).toHaveAttribute("aria-selected", "true");

  const formulas = await abrirFormulas(panel);
  await expect(tabs.getByRole("tab", { name: "Fórmulas", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(formulas).toContainText(EMPTY);
  await expect(formulas).toContainText(NO_FILES);
  await expect(formulas.getByRole("button", { name: "Añadir fórmula", exact: true })).toBeVisible();

  await formulas.getByRole("button", { name: "Pedir a Claude", exact: true }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  for (const label of ["Cuántas", "Qué leer"]) await expect(form.getByLabel(label)).toBeVisible();
  await form.getByText("Ver el mensaje").click();
  const message = form.locator("details p");
  await expect(message).toContainText(topic.id);
  await expect(message).toContainText("guardar_formulas_tema");
  await page.waitForLoadState("networkidle");
});

test("CA-11: con archivos en el tema no sale «Sube antes la teoría»", async ({ page, sembrar, usuario }) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });
  await sembrar("study_files", {
    subject_id: subject.id,
    topic_id: topic.id,
    name: "Teoría.pdf",
    kind: "teoria",
    storage_path: `${usuario.id}/subjects/${subject.id}/teoria.pdf`,
    mime_type: "application/pdf",
  });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const formulas = await abrirFormulas(await abrirTema(page, "Árboles"));
  await expect(formulas).toContainText(EMPTY);
  await expect(formulas).not.toContainText(NO_FILES);
  await page.waitForLoadState("networkidle");
});

test("CA-12: la fórmula sembrada se pinta con KaTeX; añadir, recargar, editar el título y borrar con confirmación", async ({
  page,
  sembrar,
}) => {
  const [seeded, added, edited] = [unique("Pitágoras"), unique("Fracción"), unique("Cociente")];
  const subject = await sembrar("subjects", { name: unique("Geometría") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Triángulos" });
  await sembrar("topic_formulas", { topic_id: topic.id, title: seeded, formula: "a^2+b^2=c^2", explanation: "Relación entre catetos e hipotenusa.", position: 0 });

  const confirms: string[] = [];
  page.on("dialog", (dialog) => {
    if (dialog.type() === "confirm") confirms.push(dialog.message());
  });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  let formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await expect(formulas).toContainText(seeded);
  await expect(formulas).toContainText("Relación entre catetos e hipotenusa.");
  await expect(formulas.locator(".katex:visible").first()).toBeVisible();
  await expect(formulas.getByRole("button", { name: "Pedir más a Claude", exact: true })).toBeVisible();
  await expect(formulas).not.toContainText(EMPTY);

  // Añadir: la hoja enseña la vista previa en vivo y la nueva sale sin recargar.
  await formulas.getByRole("button", { name: "Añadir fórmula", exact: true }).click();
  const create = hoja(page);
  await create.getByLabel("Título").fill(added);
  await create.getByLabel("Fórmula (LaTeX)").fill("\\frac{a}{b}");
  await create.getByLabel("Explicación (opcional)").fill("a dividido entre b.");
  await expect(create.locator(".katex").first()).toBeVisible();
  await guardar(create);
  await expect(create).toBeHidden();
  await expect(formulas).toContainText(added);
  await expect(formulas).toContainText("a dividido entre b.");
  await expect(formulas.locator(".katex:visible")).toHaveCount(2);
  // Las nuevas, al final.
  expect((await formulas.innerText()).indexOf(added)).toBeGreaterThan((await formulas.innerText()).indexOf(seeded));

  // Sigue tras recargar.
  await page.waitForLoadState("networkidle");
  await page.reload();
  formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await expect(formulas).toContainText(seeded);
  await expect(formulas).toContainText(added);
  await expect(formulas.locator(".katex:visible")).toHaveCount(2);

  // Editar el título: la hoja sale con lo guardado.
  await tarjeta(formulas, added).getByRole("button", { name: /editar/i }).click();
  const edit = hoja(page);
  await expect(edit.getByLabel("Título")).toHaveValue(added);
  await expect(edit.getByLabel("Fórmula (LaTeX)")).toHaveValue("\\frac{a}{b}");
  await edit.getByLabel("Título").fill(edited);
  await guardar(edit);
  await expect(edit).toBeHidden();
  await expect(formulas).toContainText(edited);
  await expect(formulas).not.toContainText(added);
  await expect(formulas).toContainText(seeded);

  // Borrar con confirmación: solo desaparece esa.
  await page.waitForLoadState("networkidle");
  await tarjeta(formulas, edited).getByRole("button", { name: /borrar/i }).click();
  await expect(formulas).not.toContainText(edited);
  await expect(formulas).toContainText(seeded);
  expect(confirms).toEqual([`¿Borrar «${edited}»?`]);
  await expect(formulas.locator(".katex:visible")).toHaveCount(1);

  // Y sigue borrada tras recargar.
  await page.waitForLoadState("networkidle");
  await page.reload();
  formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await expect(formulas).toContainText(seeded);
  await expect(formulas).not.toContainText(edited);
});

test("CA-12: borrar la última fórmula vuelve al estado vacío", async ({ page, sembrar }) => {
  const title = unique("Única");
  const subject = await sembrar("subjects", { name: unique("Geometría") });
  const topic = await sembrar("topics", { subject_id: subject.id, title: "Triángulos" });
  await sembrar("topic_formulas", { topic_id: topic.id, title, formula: "x", position: 0 });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await expect(formulas).toContainText(title);
  await tarjeta(formulas, title).getByRole("button", { name: /borrar/i }).click();
  await expect(formulas).toContainText(EMPTY);
  await expect(formulas).not.toContainText(title);
  await page.waitForLoadState("networkidle");
});

test("CA-12: la vista previa avisa si el LaTeX no vale y se puede guardar igual; la ficha no se rompe", async ({ page, sembrar }) => {
  const title = unique("Rota");
  const subject = await sembrar("subjects", { name: unique("Geometría") });
  await sembrar("topics", { subject_id: subject.id, title: "Triángulos" });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await formulas.getByRole("button", { name: "Añadir fórmula", exact: true }).click();
  const create = hoja(page);
  await create.getByLabel("Título").fill(title);
  await create.getByLabel("Fórmula (LaTeX)").fill("\\frac{a");
  await expect(create.getByText("No se entiende esta fórmula")).toBeVisible();
  await guardar(create);
  await expect(create).toBeHidden();
  await expect(formulas).toContainText(title);
  await expect(formulas.locator(".katex-error:visible")).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-12: los $ de los extremos se quitan al guardar", async ({ page, sembrar }) => {
  const title = unique("Con dólares");
  const subject = await sembrar("subjects", { name: unique("Geometría") });
  await sembrar("topics", { subject_id: subject.id, title: "Triángulos" });

  await page.goto(`/estudios/asignatura/${subject.id}`);
  const formulas = await abrirFormulas(await abrirTema(page, "Triángulos"));
  await formulas.getByRole("button", { name: "Añadir fórmula", exact: true }).click();
  const create = hoja(page);
  await create.getByLabel("Título").fill(title);
  await create.getByLabel("Fórmula (LaTeX)").fill("$$x^2$$");
  await guardar(create);
  await expect(create).toBeHidden();
  await expect(formulas).toContainText(title);
  await expect(formulas.locator(".katex:visible").first()).toBeVisible();
  await expect(formulas.locator(".katex-error:visible")).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  await tarjeta(formulas, title).getByRole("button", { name: /editar/i }).click();
  await expect(hoja(page).getByLabel("Fórmula (LaTeX)")).toHaveValue("x^2");
  await page.waitForLoadState("networkidle");
});

test("CA-13: ?tema=&apartado=formulas abre ese tema en sus fórmulas; un tema ajeno o un apartado desconocido se ignoran", async ({
  page,
  sembrar,
}) => {
  const title = unique("Camino mínimo");
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  const first = await sembrar("topics", { subject_id: subject.id, title: "Árboles", position: 0 });
  const second = await sembrar("topics", { subject_id: subject.id, title: "Caminos", position: 1 });
  await sembrar("topic_formulas", { topic_id: second.id, title, formula: "d(u,v)", position: 0 });
  const other = await sembrar("subjects", { name: unique("Otra") });
  const foreign = await sembrar("topics", { subject_id: other.id, title: "De otra" });

  await page.goto(`/estudios/asignatura/${subject.id}?tema=${second.id}&apartado=formulas`);
  await expect(temas(page).getByRole("tab", { name: "Caminos", exact: true })).toHaveAttribute("aria-selected", "true");
  const panel = page.locator(`[data-topic-id="${second.id}"]`);
  await expect(panel.getByRole("tab", { name: "Fórmulas", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("tabpanel", { name: "Fórmulas", exact: true })).toContainText(title);
  await expect(panel.getByText(title)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Como sin parámetros: el primer tema, en «Tipos» (la fixture falla si sale «Algo ha fallado»).
  await page.goto(`/estudios/asignatura/${subject.id}?tema=${foreign.id}&apartado=nada`);
  await expect(temas(page).getByRole("tab", { name: "Árboles", exact: true })).toHaveAttribute("aria-selected", "true");
  const visible = page.locator(`[data-topic-id="${first.id}"]`);
  await expect(visible).toBeVisible();
  await expect(visible.getByRole("tab", { name: "Tipos", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.waitForLoadState("networkidle");
});

test("CA-13: el enlace del aviso con ?tema= de la propia asignatura y un apartado desconocido abre ese tema en «Tipos»", async ({
  page,
  sembrar,
}) => {
  const subject = await sembrar("subjects", { name: unique("Grafos") });
  await sembrar("topics", { subject_id: subject.id, title: "Árboles", position: 0 });
  const second = await sembrar("topics", { subject_id: subject.id, title: "Caminos", position: 1 });

  await page.goto(`/estudios/asignatura/${subject.id}?tema=${second.id}&apartado=nada`);
  await expect(temas(page).getByRole("tab", { name: "Caminos", exact: true })).toHaveAttribute("aria-selected", "true");
  const panel = page.locator(`[data-topic-id="${second.id}"]`);
  await expect(panel.getByRole("tab", { name: "Tipos", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.waitForLoadState("networkidle");
});
