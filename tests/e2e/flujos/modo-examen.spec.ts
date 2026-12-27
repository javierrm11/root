// Modo examen (spec 019): hacer el examen con cuenta atrás opcional, terminarlo, «Corregir con Claude» y ver la nota.
// Pantallas: /estudios/practica/<id> y /estudios/ejercicio/<id>. Solo corre en el iPhone (flujos). No se abre Claude.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

type Sembrar = (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>;

type ExamOptions = {
  /** Reutiliza este tipo (para tener dos exámenes en el mismo). */
  typeId?: string;
  title?: string;
  /** Terminado (sin corregir, salvo que lleve `score`). */
  finished?: boolean;
  score?: number;
  feedback?: string;
  createdAt?: string;
};

/**
 * Un examen sembrado con 3 ejercicios (solo el primero lleva pista). Los criterios del profesor (`solution`) llevan
 * una marca única: si llegase al navegador, se vería en el HTML o en lo que manda el servidor.
 */
async function sembrarExamen(sembrar: Sembrar, options: ExamOptions = {}) {
  const id = unique("").trim();
  let typeId = options.typeId;
  if (!typeId) {
    const subject = await sembrar("subjects", { name: unique("Grafos") });
    const topic = await sembrar("topics", { subject_id: subject.id, title: "Árboles" });
    typeId = (await sembrar("exercise_types", { topic_id: topic.id, name: unique("Kruskal") })).id;
  }
  const title = options.title ?? unique("Examen de Kruskal");
  const marker = `CRITERIO-SECRETO-${id}`;
  const graded = options.score !== undefined;
  const finished = options.finished || graded;
  const when = new Date().toISOString();
  const set = await sembrar("practice_sets", {
    exercise_type_id: typeId,
    mode: "examen",
    title,
    ...(options.createdAt && { created_at: options.createdAt }),
    ...(finished && { finished_at: when, total: 3 }),
    ...(graded && { score: options.score, feedback: options.feedback ?? "Examen bien planteado.", corrected_at: when }),
  });
  const questions = [`Calcula el árbol mínimo ${id}`, `Demuestra que Kruskal es correcto ${id}`, `Justifica la complejidad ${id}`];
  const hint = `Ordena las aristas por peso ${id}`;
  const itemFeedback = [`Bien ordenado ${id}`, `Falta el argumento del corte ${id}`, `Sin justificar ${id}`];
  for (const [position, question] of questions.entries()) {
    await sembrar("practice_items", {
      set_id: set.id,
      position,
      question,
      hint: position === 0 ? hint : null,
      solution: `${marker} ${position + 1}: 2 puntos por el planteamiento y 3 por el resultado`,
      ...(graded && { feedback: itemFeedback[position] }),
    });
  }
  return { typeId, setId: set.id, title, marker, questions, hint, itemFeedback };
}

/** El texto de la cuenta atrás (`mm:ss` o `h:mm:ss`), con el que se puede calcular cuántos segundos quedan. */
const counter = (page: Page) => page.getByText(/\b\d{1,2}:\d{2}(:\d{2})?\b/).filter({ visible: true }).first();
async function secondsLeft(page: Page) {
  const text = (await counter(page).textContent()) ?? "";
  const parts = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/)!.slice(1).filter((p) => p !== undefined).map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** Pulsa la pastilla de tiempo («30 min», «Sin cronómetro»…). */
const elegirTiempo = (page: Page, label: string) => pastilla(page, label);
const empezar = (page: Page) => page.getByRole("button", { name: "Empezar examen" });
const terminar = (page: Page) => page.getByRole("button", { name: "Terminar examen" });
const corregir = (page: Page) => page.getByRole("button", { name: "Corregir con Claude", exact: true });

test("CA-17: empezar con 30 min enseña la cuenta atrás, el enunciado y solo «Pista»; se puede terminar sin responder nada", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar);
  await page.goto(`/estudios/practica/${exam.setId}`);

  // Pantalla de inicio: título, número de ejercicios y las pastillas de tiempo.
  await expect(page.getByRole("heading", { name: exam.title })).toBeVisible();
  await expect(page.getByText("3 ejercicios")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Sin cronómetro" })).toBeChecked();
  for (const label of ["30 min", "60 min", "90 min", "120 min"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText(exam.questions[0])).toHaveCount(0);

  await elegirTiempo(page, "30 min");
  await empezar(page).click();

  // En curso: cuenta atrás, el primer enunciado y solo la pista.
  await expect(empezar(page)).toHaveCount(0);
  await expect(counter(page)).toHaveText(/\b(30|29):\d{2}\b/);
  await expect(page.getByText(exam.questions[0])).toBeVisible();
  await expect(page.getByRole("button", { name: "Pista", exact: true })).toBeVisible();
  for (const name of ["Solución", "Me ha salido", "No me ha salido"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
  await expect(page.getByText(exam.marker)).toHaveCount(0);

  // La pista se despliega.
  await expect(page.getByText(exam.hint)).toHaveCount(0);
  await page.getByRole("button", { name: "Pista", exact: true }).click();
  await expect(page.getByText(exam.hint)).toBeVisible();

  // El segundo ejercicio no tiene pista y tampoco enseña solución ni respuestas.
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(page.getByText(exam.questions[1])).toBeVisible();
  await expect(page.getByRole("button", { name: "Pista" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Solución" })).toHaveCount(0);

  // «Terminar examen» está disponible sin haber respondido nada (la página acepta la confirmación).
  await expect(terminar(page)).toBeEnabled();
  await terminar(page).click();
  await expect(corregir(page)).toBeVisible();
});

test("CA-17: sin cronómetro no hay cuenta atrás", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar);
  await page.goto(`/estudios/practica/${exam.setId}`);
  await expect(page.getByRole("radio", { name: "Sin cronómetro" })).toBeChecked();
  await empezar(page).click();
  await expect(page.getByText(exam.questions[0])).toBeVisible();
  await expect(page.getByText(/\b\d{1,2}:\d{2}\b/)).toHaveCount(0);
  await expect(page.getByText("Se acabó el tiempo")).toHaveCount(0);
});

test("CA-18: al recargar con el examen empezado, la cuenta atrás sigue donde iba", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar);
  await page.goto(`/estudios/practica/${exam.setId}`);
  await elegirTiempo(page, "60 min");
  await empezar(page).click();
  await expect(counter(page)).toHaveText(/\b(60|59):\d{2}\b/);
  // Que pase algo de tiempo para distinguir «sigue donde iba» de «vuelve a empezar».
  await expect.poll(() => secondsLeft(page)).toBeLessThan(60 * 60 - 1);
  const before = await secondsLeft(page);

  await page.waitForLoadState("networkidle");
  await page.reload();

  // No vuelve a la pantalla de inicio y el contador no ha vuelto a 60:00.
  await expect(page.getByText(exam.questions[0])).toBeVisible();
  await expect(empezar(page)).toHaveCount(0);
  await expect(counter(page)).toBeVisible();
  const after = await secondsLeft(page);
  expect(after).toBeLessThanOrEqual(before);
  expect(after).toBeGreaterThan(before - 60);
});

test("CA-18: con el tiempo agotado sale «Se acabó el tiempo», el contador se queda en 0:00 y se puede seguir y terminar", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar);
  // Reloj de la página controlado: se salta el tiempo del examen sin esperar 30 minutos.
  await page.clock.install();
  await page.goto(`/estudios/practica/${exam.setId}`);
  await elegirTiempo(page, "30 min");
  await empezar(page).click();
  await expect(counter(page)).toHaveText(/\b(30|29):\d{2}\b/);
  await expect(page.getByRole("status").filter({ hasText: "Se acabó el tiempo" })).toHaveCount(0);

  await page.clock.fastForward(31 * 60 * 1000);

  const notice = page.getByRole("status").filter({ hasText: "Se acabó el tiempo" });
  await expect(notice).toBeVisible();
  await expect(counter(page)).toHaveText(/\b0:00\b/);

  // No corta nada: se puede seguir con los ejercicios y terminar cuando se quiera.
  await expect(page.getByText(exam.questions[0])).toBeVisible();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await expect(page.getByText(exam.questions[1])).toBeVisible();
  await expect(terminar(page)).toBeEnabled();
  await terminar(page).click();
  await expect(corregir(page)).toBeVisible();
});

test("CA-19: un examen terminado enseña «Corregir con Claude» con su formulario de notas libres, sin nota ni criterios", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar, { finished: true });
  await page.goto(`/estudios/practica/${exam.setId}`);

  await expect(corregir(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Corregir de nuevo con Claude" })).toHaveCount(0);
  await expect(page.getByText(/\d+(,\d)?\/10/)).toHaveCount(0);
  await expect(page.getByText(exam.marker)).toHaveCount(0);

  await corregir(page).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  const notes = form.getByRole("textbox");
  await expect(notes).toBeVisible();
  await notes.fill("el profesor puntúa el planteamiento");
  // El enlace lleva la tanda, las herramientas y las notas; no se pulsa (no se abre Claude).
  const open = form.getByRole("link", { name: "Abrir en Claude" });
  const href = decodeURIComponent((await open.getAttribute("href")) ?? "");
  expect(href).toContain("Con root:");
  expect(href).toContain(exam.setId);
  expect(href).toContain(exam.title);
  expect(href).toContain("guardar_correccion_practica");
  expect(href).toContain("ver_practica");
  expect(href).toContain("el profesor puntúa el planteamiento");
});

test("CA-19: un examen corregido enseña la nota, el comentario general y el de cada ejercicio, sin criterios ni solución", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar, { score: 7.5, feedback: "Buen planteamiento, pero falta rigor en las demostraciones." });
  await page.goto(`/estudios/practica/${exam.setId}`);

  await expect(page.getByText("7,5/10")).toBeVisible();
  await expect(page.getByText("Buen planteamiento, pero falta rigor en las demostraciones.")).toBeVisible();
  for (const comment of exam.itemFeedback) await expect(page.getByText(comment)).toBeVisible();
  await expect(page.getByRole("button", { name: "Corregir de nuevo con Claude" })).toBeVisible();
  await expect(corregir(page)).toHaveCount(0);

  // Los criterios del profesor no se enseñan, y no hay «¡Dominado!» ni «Necesitas N» de las otras modalidades.
  await expect(page.getByText(exam.marker)).toHaveCount(0);
  await expect(page.getByText("¡Dominado!")).toHaveCount(0);
  await expect(page.getByText(/Necesitas \d+ para dominarlo/)).toHaveCount(0);
  expect(await page.content()).not.toContain(exam.marker);
});

test("CA-19: la lista de tandas del tipo marca «Examen» y la nota, o «Sin corregir», y la cabecera usa la nota × 10 %", async ({ page, sembrar }) => {
  const sinCorregir = await sembrarExamen(sembrar, { title: unique("Examen pendiente"), finished: true, createdAt: "2026-12-01T10:00:00+00:00" });
  const corregido = await sembrarExamen(sembrar, {
    typeId: sinCorregir.typeId,
    title: unique("Examen corregido"),
    score: 7.5,
    createdAt: "2026-12-02T10:00:00+00:00",
  });

  await page.goto(`/estudios/ejercicio/${sinCorregir.typeId}`);
  await page.getByRole("tab", { name: /^Tandas/ }).filter({ visible: true }).click();
  const tandas = seccion(page, "Tandas");

  const rowOf = (title: string) => tandas.getByRole("link").filter({ hasText: title });
  await expect(rowOf(corregido.title)).toContainText("Examen");
  await expect(rowOf(corregido.title)).toContainText("7,5/10");
  await expect(rowOf(sinCorregir.title)).toContainText("Examen");
  await expect(rowOf(sinCorregir.title)).toContainText("Sin corregir");
  await expect(rowOf(sinCorregir.title)).not.toContainText("/10");

  // La estadística de la cabecera (la última tanda terminada) usa la nota × 10 %.
  await expect(page.getByText("75 %").filter({ visible: true }).first()).toBeVisible();
});

test("CA-6: «Pedir a Claude» ofrece la modalidad Examen y su mensaje pide criterios del profesor", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar, { finished: true });
  await page.goto(`/estudios/ejercicio/${exam.typeId}`);
  await page.getByRole("tab", { name: "Practicar" }).filter({ visible: true }).click();
  // Una fila por modalidad (Test, Desarrollo y Examen), cada una con su botón.
  await expect(page.getByText("Examen", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Pedir a Claude" }).filter({ visible: true }).last().click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  await expect(form.getByLabel("Modalidad")).toHaveValue("examen");
  await form.getByText("Ver el mensaje").click();
  await expect(form.getByText(/criterios de puntuación/)).toBeVisible();
  await expect(form.getByText(/crear_practica/)).toBeVisible();
});

test("la solución del profesor no viaja al navegador en un examen (ni sin empezar, ni en curso, ni corregido)", async ({ page, sembrar }) => {
  const exam = await sembrarExamen(sembrar);
  const graded = await sembrarExamen(sembrar, { score: 6, typeId: exam.typeId });
  const bodies: string[] = [];
  page.on("response", async (response) => {
    try {
      bodies.push(await response.text());
    } catch {
      // Respuestas sin cuerpo o binarias (imágenes, redirecciones): no interesan.
    }
  });

  await page.goto(`/estudios/practica/${exam.setId}`);
  await empezar(page).click();
  await expect(page.getByText(exam.questions[0])).toBeVisible();
  await page.getByRole("button", { name: "Pista", exact: true }).click();
  await expect(page.getByText(exam.hint)).toBeVisible();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await terminar(page).click();
  await expect(corregir(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.goto(`/estudios/practica/${graded.setId}`);
  await expect(page.getByText("6/10")).toBeVisible();
  await page.waitForLoadState("networkidle");

  const everything = bodies.join("\n");
  // Control: lo que sí es del cliente (la pista y los enunciados) está en lo capturado.
  expect(everything).toContain(exam.hint);
  expect(everything).toContain(exam.questions[0]);
  // Los criterios del profesor, no.
  expect(everything).not.toContain(exam.marker);
  expect(everything).not.toContain(graded.marker);
  expect(await page.content()).not.toContain(graded.marker);
});

test("CA-20: la pantalla del examen (empezar, en curso, aviso de fin y corregido) no tiene fallos de accesibilidad críticos @a11y", async ({ page, sembrar }) => {
  const fresh = await sembrarExamen(sembrar);
  const graded = await sembrarExamen(sembrar, { score: 7.5, typeId: fresh.typeId });
  const criticals = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    return violations.filter((v) => v.impact === "critical").map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
  };

  await page.clock.install();
  await page.goto(`/estudios/practica/${fresh.setId}`);
  await page.waitForLoadState("networkidle");

  // Empezar: las pastillas son radios con nombre y los botones también.
  for (const name of ["Sin cronómetro", "30 min", "60 min", "90 min", "120 min"]) {
    await expect(page.getByRole("radio", { name: new RegExp(`^${name}$`) })).toHaveCount(1);
  }
  await expect(empezar(page)).toBeVisible();
  expect(await criticals(), "pantalla de inicio").toEqual([]);

  // En curso, con teclado: las pastillas se eligen con el teclado y el botón de empezar tiene nombre.
  await page.getByRole("radio", { name: "30 min" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("radio", { name: "30 min" })).toBeChecked();
  await empezar(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(fresh.questions[0])).toBeVisible();
  await expect(page.getByRole("button", { name: "Pista", exact: true })).toBeVisible();
  await expect(terminar(page)).toBeVisible();
  expect(await criticals(), "en curso").toEqual([]);

  // Fin del tiempo: el aviso es un role="status".
  await page.clock.fastForward(31 * 60 * 1000);
  await expect(page.getByRole("status").filter({ hasText: "Se acabó el tiempo" })).toBeVisible();
  expect(await criticals(), "tiempo agotado").toEqual([]);

  // Terminado y corregido.
  await terminar(page).click();
  await expect(corregir(page)).toBeVisible();
  expect(await criticals(), "terminado").toEqual([]);
  await page.goto(`/estudios/practica/${graded.setId}`);
  await expect(page.getByText("7,5/10")).toBeVisible();
  expect(await criticals(), "corregido").toEqual([]);
});
