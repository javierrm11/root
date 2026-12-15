// Empleo (spec 016, CA-23 a CA-27): el menú y las pestañas, la lista de ofertas (vacía y con datos, filtros y orden),
// la ficha de una oferta y lo que hace el usuario (estado, añadir a mano y borrar). Las ofertas las deja Claude por MCP:
// aquí se siembran. Solo corre en `movil`.
// Spec 017 (CA-16 a CA-18): la lista enseña solo los últimos 7 días (con «Hoy», «3 días», «7 días» y el orden «Más nuevas»),
// la pestaña «Correo» de la ficha y el CV adaptado en texto (sin «Abrir PDF»). Las fechas son relativas a hoy (fixture `dia`).
import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { expect, pastilla, sheet, test } from "../support/fixtures";
import type { E2EUser } from "../support/e2e-user";
import { unique } from "../support/seed";

type Sembrar = (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>;

const EMPTY = "Aún no hay ofertas. Pídele a Claude que busque en los portales o en tu correo, o añade una a mano.";
const NO_CV = "Sube tu CV en la pestaña Currículum para que Claude pueda valorar el encaje y adaptarlo";
const NOTE = "Estimación de Claude a partir de tu CV y de la oferta. No es la probabilidad real de que te llamen";

/** Siembra una oferta con lo mínimo y lo que se indique. */
const oferta = (sembrar: Sembrar, fields: Record<string, unknown> = {}) =>
  sembrar("job_offers", { title: unique("Oferta"), company: "Acme", source: "linkedin", dedupe_key: unique("clave"), ...fields });

/** Siembra el CV del usuario (la fila basta para que la app sepa que hay uno) y devuelve la fecha de subida. */
async function sembrarCv(usuario: E2EUser) {
  const { data, error } = await usuario.db
    .from("resumes")
    .insert({ file_path: `${usuario.id}/curriculum/${randomUUID()}.pdf`, file_name: "cv.pdf" })
    .select("uploaded_at")
    .single();
  if (error) throw new Error(`No se pudo sembrar el CV: ${error.message}`);
  return data.uploaded_at as string;
}

/** La tarjeta de una oferta en la lista: el ancestro más cercano al título que lleva su encaje («82 %» o «Sin valorar»). */
const tarjeta = (page: Page, title: string) =>
  page.getByText(title, { exact: true }).first().locator("xpath=ancestor::*[contains(., '%') or contains(., 'Sin valorar')][1]");

const posicion = async (locator: Locator) => (await locator.boundingBox())!.y;
/** Color y fondo de un elemento: dos tonos distintos se ven distintos. */
const estilo = (locator: Locator) =>
  locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.color}|${s.backgroundColor}`;
  });

const pill = (page: Page, label: string, count: number) => page.getByRole("link", { name: new RegExp(`^${label}\\s*${count}$`) });

test("CA-23: el menú de Brote lleva a Empleo con las pestañas Currículum y Ofertas, y /curriculum redirige", async ({ page }) => {
  await page.getByRole("button", { name: "Abrir menú" }).click();
  const menu = sheet(page, "Tu panel");
  await expect(menu.getByRole("link", { name: /Currículum/ })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: /Empleo/ })).toContainText("Tu CV, ofertas y empresas"); // spec 018: antes «Tu CV y las ofertas»
  await menu.getByRole("link", { name: /Empleo/ }).click();

  // /empleo lleva a Currículum, con la pantalla de siempre.
  await expect(page).toHaveURL(/\/empleo\/curriculum$/);
  const curriculum = page.getByRole("link", { name: "Currículum", exact: true }).filter({ visible: true });
  const ofertas = page.getByRole("link", { name: "Ofertas", exact: true }).filter({ visible: true });
  await expect(curriculum).toHaveAttribute("aria-current", "page");
  await expect(ofertas).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tu CV" })).toBeVisible();
  await expect(page.getByText("Aún no has subido tu CV")).toBeVisible();

  // Las pestañas se recorren sin recargar.
  await ofertas.click();
  await expect(page).toHaveURL(/\/empleo\/ofertas$/);
  await expect(ofertas).toHaveAttribute("aria-current", "page");
  await curriculum.click();
  await expect(page).toHaveURL(/\/empleo\/curriculum$/);
  await page.waitForLoadState("networkidle");

  // La ruta vieja y la raíz de Empleo redirigen.
  await page.goto("/curriculum");
  await expect(page).toHaveURL(/\/empleo\/curriculum$/);
  await expect(page.getByText("Aún no has subido tu CV")).toBeVisible();
  await page.goto("/empleo");
  await expect(page).toHaveURL(/\/empleo\/curriculum$/);
  await page.waitForLoadState("networkidle");
});

test("CA-24: sin ofertas, la lista enseña el estado vacío, «Buscar ofertas» con sus tres botones y la línea de subir el CV", async ({ page }) => {
  // Que el enlace no salga de la app durante el test.
  await page.context().route("https://claude.ai/**", (route) => route.fulfill({ body: "Claude" }));

  await page.goto("/empleo/ofertas");
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Buscar ofertas" })).toBeVisible();
  for (const name of ["Buscar en portales", "Buscar en el correo", "Guion de llamada"]) {
    await expect(page.getByRole("button", { name }), name).toBeVisible();
  }
  await expect(page.getByText(NO_CV)).toBeVisible();
  await expect(page.getByRole("button", { name: "Añadir una oferta" })).toBeVisible();

  // «Buscar en portales» abre su formulario de «Pedir a Claude».
  await page.getByRole("button", { name: "Buscar en portales" }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  await expect(form.getByLabel(/Puesto/i)).toBeVisible();
  await expect(form.getByLabel(/Ubicaci/i)).toBeVisible();
  await expect(form.getByLabel(/Portales/i)).toBeVisible();
  await expect(form.getByLabel(/Cu[aá]ntas/i)).toBeVisible();

  await form.getByLabel(/Puesto/i).fill("Desarrollador web");
  await form.getByLabel(/Ubicaci/i).fill("Remoto");
  const open = form.getByRole("link", { name: "Abrir en Claude" });
  await expect(open).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=Con%20root/);
  await expect(open).toHaveAttribute("href", /Desarrollador%20web/);
  await expect(open).toHaveAttribute("href", /guardar_ofertas/);
  await page.waitForLoadState("networkidle");
});

test("CA-24: con el CV subido desaparece la línea de subir el CV", async ({ page, usuario }) => {
  await sembrarCv(usuario);
  await page.goto("/empleo/ofertas");
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByText(NO_CV)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});

test("CA-25: la lista ordena por encaje (sin valorar al final), enseña tonos, «falta algo clave» y «CV anterior», y los filtros reducen la lista", async ({
  page,
  sembrar,
  usuario,
}) => {
  const cvAt = await sembrarCv(usuario);
  const [alto, medio, sin, descartada] = [unique("Backend en Acme"), unique("Frontend en Beta"), unique("Fullstack en Gamma"), unique("Datos en Delta")];
  const rated = { match_summary: "Resumen de Claude", match_fits: ["Node.js"], match_mismatch: [], rated_at: new Date().toISOString() };

  // Se siembran en desorden: el orden de la lista no depende del de inserción.
  await oferta(sembrar, { title: sin, source: "correo" });
  await oferta(sembrar, {
    title: medio,
    source: "infojobs",
    match_score: 55,
    match_verdict: "adaptar",
    match_gaps: [{ texto: "Docker", gravedad: "pesa" }],
    rated_resume_at: "2026-01-01T00:00:00Z", // de un CV anterior al actual
    ...rated,
  });
  await oferta(sembrar, {
    title: alto,
    source: "linkedin",
    match_score: 82,
    match_verdict: "aplicar",
    match_gaps: [{ texto: "Experiencia con AWS", gravedad: "bloquea" }],
    rated_resume_at: cvAt,
    ...rated,
  });
  await oferta(sembrar, {
    title: descartada,
    source: "infojobs",
    status: "descartada",
    match_score: 90,
    match_verdict: "aplicar",
    match_gaps: [],
    rated_resume_at: cvAt,
    ...rated,
  });

  await page.goto("/empleo/ofertas");
  const [cAlto, cMedio, cSin, cDescartada] = [alto, medio, sin, descartada].map((title) => tarjeta(page, title));
  for (const card of [cAlto, cMedio, cSin, cDescartada]) await expect(card).toBeVisible();

  // Orden: 90 (descartada), 82, 55 y la sin valorar al final.
  const [yDescartada, yAlto, yMedio, ySin] = [await posicion(cDescartada), await posicion(cAlto), await posicion(cMedio), await posicion(cSin)];
  expect(yDescartada).toBeLessThan(yAlto);
  expect(yAlto).toBeLessThan(yMedio);
  expect(yMedio).toBeLessThan(ySin);

  // Cada una enseña su encaje, con un tono por tramo (verde para 82, ámbar para 55).
  await expect(cDescartada).toContainText(/90\s?%/);
  const pctAlto = cAlto.getByText(/^\s*82\s?%\s*$/);
  const pctMedio = cMedio.getByText(/^\s*55\s?%\s*$/);
  await expect(pctAlto).toBeVisible();
  await expect(pctMedio).toBeVisible();
  expect(await estilo(pctAlto), "el tono de 82 no es el de 55").not.toBe(await estilo(pctMedio));
  await expect(cSin).toContainText("Sin valorar");
  await expect(cSin).not.toContainText("%");

  // Chips: «Te falta algo clave» solo en la que tiene un punto que bloquea; «CV anterior» solo en la valorada con un CV viejo.
  await expect(cAlto.getByText("Te falta algo clave")).toBeVisible();
  for (const card of [cMedio, cSin, cDescartada]) await expect(card.getByText("Te falta algo clave")).toHaveCount(0);
  await expect(cMedio.getByText(/CV anterior/)).toBeVisible();
  for (const card of [cAlto, cSin, cDescartada]) await expect(card.getByText(/CV anterior/)).toHaveCount(0);
  await expect(cDescartada.getByText("Descartada", { exact: true })).toBeVisible();
  await expect(cAlto.getByText("Nueva", { exact: true })).toHaveCount(0); // el chip de estado solo sale si no es «Nueva»

  // Contadores de los filtros de estado.
  await expect(pill(page, "Todas", 4).first()).toBeVisible();
  await expect(pill(page, "Nuevas", 3)).toBeVisible();
  await expect(pill(page, "Aplicadas", 0)).toBeVisible();
  await expect(pill(page, "Descartadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Filtro de estado «Descartadas»: queda una, y su contador lo dice.
  await pill(page, "Descartadas", 1).click();
  await expect(tarjeta(page, descartada)).toBeVisible();
  for (const title of [alto, medio, sin]) await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  await expect(pill(page, "Descartadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Filtro de fuente «InfoJobs», desde la lista completa: quedan dos (la 55 y la descartada) y su contador coincide.
  await page.goto("/empleo/ofertas");
  await expect(page.getByText(alto, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /^InfoJobs\s*2$/ }).click();
  await expect(page.getByText(alto, { exact: true })).toHaveCount(0);
  await expect(page.getByText(sin, { exact: true })).toHaveCount(0);
  await expect(page.getByText(medio, { exact: true })).toBeVisible();
  await expect(page.getByText(descartada, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /^InfoJobs\s*2$/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-26: la ficha enseña el encaje, el CV adaptado, el guion y la oferta, con el enlace seguro", async ({ page, sembrar, usuario }) => {
  const cvAt = await sembrarCv(usuario);

  const title = unique("Backend Node");
  const url = "https://jobs.example.com/backend-node-1";
  const { id } = await oferta(sembrar, {
    title,
    company: "Acme Labs",
    source: "linkedin",
    url,
    location: "Madrid · híbrido",
    salary: "32.000 €",
    description: "## Funciones\n\nDiseñar APIs REST con Node.js.\n\n## Requisitos\n\nTypeScript y SQL.",
    contact: "Laura Gómez · laura@acme.com",
    match_score: 82,
    match_verdict: "adaptar",
    match_summary: "Encaja bien en backend; le falta experiencia con Docker.",
    match_fits: ["Node.js y TypeScript", "Proyectos con pagos"],
    match_gaps: [
      { texto: "Docker en producción", gravedad: "bloquea" },
      { texto: "Experiencia con AWS", gravedad: "pesa" },
      { texto: "Conocer Kubernetes", gravedad: "menor" },
    ],
    match_mismatch: ["Presencial en Barcelona"],
    match_advice: "Matiza el proyecto de la tienda online.",
    rated_at: new Date().toISOString(),
    rated_resume_at: cvAt,
    cv_text: "## Experiencia\n\n- Desarrolladora backend en Ñandú Software",
    cv_letter: "Hola, me interesa el puesto de backend.",
    cv_at: new Date().toISOString(),
    call_script: "## Apertura\n\nHola, soy Ana, te llamo por la oferta de backend.\n\n## Preguntas\n\n- ¿Cuál es el proceso?",
    call_script_at: new Date().toISOString(),
  });

  await page.goto(`/empleo/oferta/${id}`);

  // Spec 017: cinco pestañas, con «Correo» entre «Llamada» y «Oferta».
  await expect(page.getByRole("tablist", { name: "Secciones de la oferta" }).getByRole("tab")).toHaveText(["Encaje", "Mi CV", "Llamada", "Correo", "Oferta"]);

  // Cabecera: título, empresa, ubicación, salario, fuente, enlace seguro y estado.
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  for (const text of ["Acme Labs", "Madrid · híbrido", "32.000 €", "LinkedIn"]) await expect(page.getByText(text).first(), text).toBeVisible();
  const open = page.getByRole("link", { name: "Abrir oferta" });
  await expect(open).toHaveAttribute("href", url);
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", /noopener/);
  for (const name of ["Nueva", "Aplicada", "Descartada"]) await expect(page.getByRole("button", { name, exact: true }), name).toBeVisible();

  // Encaje.
  await page.getByRole("tab", { name: "Encaje", exact: true }).click();
  await expect(page.getByText(/82\s?%/).first()).toBeVisible();
  await expect(page.getByText("Aplica adaptando el CV", { exact: true })).toBeVisible();
  await expect(page.getByText("Encaja bien en backend; le falta experiencia con Docker.")).toBeVisible();
  for (const heading of [/^Cuadra\b/, /^Te falta\b/, /^No cuadra\b/]) await expect(page.getByText(heading).first(), String(heading)).toBeVisible();
  for (const text of ["Node.js y TypeScript", "Proyectos con pagos", "Docker en producción", "Experiencia con AWS", "Conocer Kubernetes", "Presencial en Barcelona", "Matiza el proyecto de la tienda online."]) {
    await expect(page.getByText(text), text).toBeVisible();
  }
  for (const severity of ["Bloquea", "Pesa", "Menor"]) await expect(page.getByText(severity, { exact: true }).first(), severity).toBeVisible();
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect(page.getByText("Valorada con un CV anterior")).toHaveCount(0); // se valoró con el CV actual

  // Mi CV: el texto del CV adaptado y la carta (spec 017: ya no hay PDF que abrir).
  await page.getByRole("tab", { name: "Mi CV", exact: true }).click();
  await expect(page.getByText("Desarrolladora backend en Ñandú Software")).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir PDF" })).toHaveCount(0);
  await expect(page.getByText("Hola, me interesa el puesto de backend.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar texto" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Adaptar mi CV a esta oferta" })).toBeVisible();

  // Llamada: el guion y el botón para pedirlo de nuevo.
  await page.getByRole("tab", { name: "Llamada", exact: true }).click();
  await expect(page.getByText("Hola, soy Ana, te llamo por la oferta de backend.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pedir guion de llamada" })).toBeVisible();

  // Oferta: el texto tal como lo guardó Claude, el contacto y de dónde salió.
  await page.getByRole("tab", { name: "Oferta", exact: true }).click();
  await expect(page.getByText("Diseñar APIs REST con Node.js.")).toBeVisible();
  await expect(page.getByText("TypeScript y SQL.")).toBeVisible();
  await expect(page.getByText("Laura Gómez · laura@acme.com")).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-26: una valoración de un CV anterior avisa y ofrece «Valorar de nuevo»; una oferta sin valorar ofrece «Valorar encaje»", async ({
  page,
  sembrar,
  usuario,
}) => {
  await sembrarCv(usuario);
  const old = await oferta(sembrar, {
    title: unique("Vieja"),
    match_score: 70,
    match_verdict: "adaptar",
    match_summary: "Valorada hace tiempo.",
    match_fits: [],
    match_gaps: [],
    match_mismatch: [],
    rated_at: "2026-01-01T00:00:00Z",
    rated_resume_at: "2026-01-01T00:00:00Z",
  });
  const fresh = await oferta(sembrar, { title: unique("Nueva") });

  await page.goto(`/empleo/oferta/${old.id}`);
  await expect(page.getByText("Valorada con un CV anterior")).toBeVisible();
  await expect(page.getByRole("button", { name: "Valorar de nuevo" })).toBeVisible();

  await page.goto(`/empleo/oferta/${fresh.id}`);
  await expect(page.getByRole("button", { name: "Valorar encaje" })).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-27: cambiar el estado persiste, añadir una oferta a mano la pone en la lista y borrar pide confirmación y la quita", async ({ page, sembrar }) => {
  const [first, added] = [unique("Oferta uno"), unique("Oferta a mano")];
  const { id } = await oferta(sembrar, { title: first, company: "Acme" });
  const confirms: string[] = [];
  page.on("dialog", (dialog) => {
    if (dialog.type() === "confirm") confirms.push(dialog.message());
  });

  // Estado: «Aplicada» sigue tras recargar y se ve en la lista.
  await page.goto(`/empleo/oferta/${id}`);
  await page.getByRole("button", { name: "Aplicada", exact: true }).click();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await page.goto("/empleo/ofertas");
  await expect(tarjeta(page, first).getByText("Aplicada", { exact: true })).toBeVisible();
  await expect(pill(page, "Aplicadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Añadir una oferta a mano.
  await page.getByRole("button", { name: "Añadir una oferta" }).click();
  const form = sheet(page, "Añadir una oferta");
  await form.getByLabel(/^T[ií]tulo/).fill(added);
  await form.getByLabel(/^Empresa/).fill("Beta");
  const source = form.getByLabel("Fuente", { exact: true });
  if (await source.count()) await source.selectOption({ label: "Indeed" });
  else await pastilla(form, "Indeed");
  await form.getByRole("button", { name: /^(Guardar|Añadir)/ }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(added, { exact: true })).toBeVisible();
  await expect(page.getByText(first, { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByText(added, { exact: true })).toBeVisible();

  // Borrar la primera desde su ficha: pide confirmación y desaparece (también tras recargar).
  await page.getByText(first, { exact: true }).first().click();
  await expect(page).toHaveURL(/\/empleo\/oferta\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Borrar oferta" }).click();
  await expect(page).toHaveURL(/\/empleo\/ofertas$/);
  expect(confirms).toHaveLength(1);
  expect(confirms[0].length).toBeGreaterThan(0);
  await expect(page.getByText(first, { exact: true })).toHaveCount(0);
  await expect(page.getByText(added, { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByText(first, { exact: true })).toHaveCount(0);
  await expect(page.getByText(added, { exact: true })).toBeVisible();
});

// ─── Spec 017 ───────────────────────────────────────────────────

test("CA-16: la lista enseña las de 7 días y la aplicada, filtra por «Hoy», «3 días» y «7 días» con su contador, y «Más nuevas» pone la de hoy arriba", async ({
  page,
  sembrar,
  dia,
}) => {
  const [hoy, tres, siete, diez, aplicada] = [unique("Backend en Acme"), unique("Frontend en Beta"), unique("Fullstack en Gamma"), unique("Datos en Delta"), unique("Móvil en Épsilon")];
  const rated = { match_verdict: "adaptar", match_summary: "Resumen de Claude", match_fits: [], match_gaps: [], match_mismatch: [], rated_at: new Date().toISOString() };

  // Fechas de publicación: hoy, hace 3, hace 7 y hace 10 días, y una aplicada de hace 20. El encaje va al revés que la fecha.
  await oferta(sembrar, { title: hoy, source: "linkedin", posted_on: dia(0), match_score: 40, ...rated });
  await oferta(sembrar, { title: tres, source: "infojobs", posted_on: dia(-3), match_score: 90, ...rated });
  await oferta(sembrar, { title: siete, source: "linkedin", posted_on: dia(-7), match_score: 70, ...rated });
  await oferta(sembrar, { title: diez, source: "linkedin", posted_on: dia(-10), match_score: 95, ...rated });
  await oferta(sembrar, { title: aplicada, source: "indeed", status: "aplicada", posted_on: dia(-20), match_score: 60, ...rated });

  // Por defecto: 7 días, ordenadas por encaje; sale la aplicada vieja y no la de hace 10 días.
  await page.goto("/empleo/ofertas");
  const [cHoy, cTres, cSiete, cAplicada] = [hoy, tres, siete, aplicada].map((title) => tarjeta(page, title));
  for (const card of [cHoy, cTres, cSiete, cAplicada]) await expect(card).toBeVisible();
  await expect(page.getByText(diez, { exact: true })).toHaveCount(0);
  const [yTres, ySiete, yAplicada, yHoy] = [await posicion(cTres), await posicion(cSiete), await posicion(cAplicada), await posicion(cHoy)];
  expect(yTres, "90 %").toBeLessThan(ySiete);
  expect(ySiete, "70 %").toBeLessThan(yAplicada);
  expect(yAplicada, "60 %").toBeLessThan(yHoy);

  // Cada tarjeta dice cuánto hace de la oferta.
  await expect(cHoy.getByText("Hoy", { exact: true })).toBeVisible();
  await expect(cTres.getByText("Hace 3 días", { exact: true })).toBeVisible();
  await expect(cSiete.getByText("Hace 7 días", { exact: true })).toBeVisible();
  await expect(cAplicada.getByText("Hace 20 días", { exact: true })).toBeVisible();

  // Las pastillas de antigüedad llevan su contador (con los otros filtros aplicados).
  await expect(pill(page, "7 días", 4)).toBeVisible();
  await expect(pill(page, "3 días", 2)).toBeVisible();
  await expect(pill(page, "Hoy", 1)).toBeVisible();
  await expect(pill(page, "Aplicadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // «Hoy»: solo la de hoy.
  await pill(page, "Hoy", 1).click();
  await expect(page).toHaveURL(/edad=hoy/);
  await expect(tarjeta(page, hoy)).toBeVisible();
  for (const title of [tres, siete, aplicada, diez]) await expect(page.getByText(title, { exact: true }), title).toHaveCount(0);
  await expect(pill(page, "Hoy", 1)).toHaveAttribute("aria-current", "page");
  await page.waitForLoadState("networkidle");

  // «3 días»: la de hoy y la de hace 3; la aplicada vieja ya no sale.
  await pill(page, "3 días", 2).click();
  await expect(page).toHaveURL(/edad=3/);
  await expect(tarjeta(page, hoy)).toBeVisible();
  await expect(tarjeta(page, tres)).toBeVisible();
  for (const title of [siete, aplicada, diez]) await expect(page.getByText(title, { exact: true }), title).toHaveCount(0);
  await expect(pill(page, "Aplicadas", 0)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // «7 días»: vuelve todo lo visible, con la aplicada vieja.
  await pill(page, "7 días", 4).click();
  await expect(tarjeta(page, aplicada)).toBeVisible();
  await expect(tarjeta(page, siete)).toBeVisible();
  await expect(page.getByText(diez, { exact: true })).toHaveCount(0);
  await expect(pill(page, "Aplicadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // «Más nuevas»: la de hoy arriba aunque tenga el peor encaje; luego por fecha de publicación.
  await page.getByRole("link", { name: "Más nuevas", exact: true }).click();
  await expect(page).toHaveURL(/orden=nuevas/);
  await expect(tarjeta(page, hoy)).toBeVisible();
  const [nHoy, nTres, nSiete, nAplicada] = [await posicion(tarjeta(page, hoy)), await posicion(tarjeta(page, tres)), await posicion(tarjeta(page, siete)), await posicion(tarjeta(page, aplicada))];
  expect(nHoy).toBeLessThan(nTres);
  expect(nTres).toBeLessThan(nSiete);
  expect(nSiete).toBeLessThan(nAplicada);
  await expect(page.getByRole("link", { name: "Más nuevas", exact: true })).toHaveAttribute("aria-current", "page");
  await page.waitForLoadState("networkidle");

  // «Mejor encaje» vuelve al orden de siempre.
  await page.getByRole("link", { name: "Mejor encaje", exact: true }).click();
  await expect(tarjeta(page, tres)).toBeVisible();
  expect(await posicion(tarjeta(page, tres))).toBeLessThan(await posicion(tarjeta(page, hoy)));
  await page.waitForLoadState("networkidle");
});

test("CA-17: la pestaña «Correo» enseña para, asunto y mensaje con sus botones de copiar y la nota del PDF; sin correo ofrece «Pedir correo»; la lista marca «Correo listo» solo en la primera", async ({
  page,
  sembrar,
  dia,
}) => {
  // Que el enlace no salga de la app durante el test.
  await page.context().route("https://claude.ai/**", (route) => route.fulfill({ body: "Claude" }));

  const [withMail, withoutMail] = [unique("Backend con correo"), unique("Frontend sin correo")];
  const body = "Hola Laura,\n\nMe interesa el puesto de backend por mi experiencia con Node.js.\n\nAdjunto mi CV.\n\nUn saludo,\nAna";
  const first = await oferta(sembrar, {
    title: withMail,
    source: "correo",
    posted_on: dia(-1),
    email_to: "rrhh@acme-labs.com",
    email_subject: "Candidatura: Backend en Acme Labs",
    email_body: body,
    email_at: new Date().toISOString(),
  });
  const second = await oferta(sembrar, { title: withoutMail, source: "linkedin", posted_on: dia(-1) });

  // Lista: «Correo listo» solo en la que lo tiene.
  await page.goto("/empleo/ofertas");
  await expect(tarjeta(page, withMail).getByText("Correo listo", { exact: true })).toBeVisible();
  await expect(tarjeta(page, withoutMail)).toBeVisible();
  await expect(tarjeta(page, withoutMail).getByText("Correo listo")).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  // Ficha con correo: «Para», «Asunto» y el mensaje, cada uno con su botón de copiar, y la nota del PDF.
  await page.goto(`/empleo/oferta/${first.id}`);
  await page.getByRole("tab", { name: "Correo", exact: true }).click();
  await expect(page.getByText("Para", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Asunto", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("rrhh@acme-labs.com")).toBeVisible();
  await expect(page.getByText("Candidatura: Backend en Acme Labs")).toBeVisible();
  await expect(page.getByText("Me interesa el puesto de backend por mi experiencia con Node.js.")).toBeVisible();
  for (const name of ["Copiar dirección", "Copiar asunto", "Copiar mensaje"]) await expect(page.getByRole("button", { name, exact: true }), name).toBeVisible();
  await expect(page.getByText("Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree (pestaña Mi CV)")).toBeVisible();

  // Ficha sin correo: la explicación y «Pedir correo» (que abre «Pedir a Claude» con la id de la oferta), sin botones de copiar.
  await page.goto(`/empleo/oferta/${second.id}`);
  await page.getByRole("tab", { name: "Correo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pedir correo" })).toBeVisible();
  for (const name of ["Copiar dirección", "Copiar asunto", "Copiar mensaje"]) await expect(page.getByRole("button", { name, exact: true }), name).toHaveCount(0);
  await page.getByRole("button", { name: "Pedir correo" }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  const open = form.getByRole("link", { name: "Abrir en Claude" });
  await expect(open).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=Con%20root/);
  await expect(open).toHaveAttribute("href", /guardar_correo_oferta/);
  await expect(open).toHaveAttribute("href", new RegExp(second.id));
  await page.waitForLoadState("networkidle");
});

test("CA-18: «Mi CV» enseña el CV adaptado en texto, «Copiar texto», la carta y la nota del PDF, sin «Abrir PDF»; sin CV adaptado ofrece «Adaptar mi CV a esta oferta»", async ({
  page,
  sembrar,
  usuario,
}) => {
  await sembrarCv(usuario);
  const withCv = await oferta(sembrar, {
    title: unique("Backend con CV"),
    cv_text: "## Experiencia\n\n- Desarrolladora backend en Ñandú Software\n- Redujo el coste de la nube un 30 %",
    cv_letter: "Hola, me interesa el puesto de backend.",
    cv_at: new Date().toISOString(),
  });
  const withoutCv = await oferta(sembrar, { title: unique("Frontend sin CV") });

  // Con CV adaptado: el texto, la carta, los botones de copiar y la nota; ningún PDF.
  await page.goto(`/empleo/oferta/${withCv.id}`);
  await page.getByRole("tab", { name: "Mi CV", exact: true }).click();
  await expect(page.getByText("Desarrolladora backend en Ñandú Software")).toBeVisible();
  await expect(page.getByText("Redujo el coste de la nube un 30 %")).toBeVisible();
  await expect(page.getByText("Hola, me interesa el puesto de backend.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar texto" })).toHaveCount(2); // el CV y la carta
  await expect(page.getByText("El PDF te lo crea Claude en el chat: descárgalo de la conversación")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adaptar mi CV a esta oferta" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir PDF" })).toHaveCount(0);
  await expect(page.locator('a[href*=".pdf"]')).toHaveCount(0);

  // Sin CV adaptado: «Adaptar mi CV a esta oferta» y nada que copiar.
  await page.goto(`/empleo/oferta/${withoutCv.id}`);
  await page.getByRole("tab", { name: "Mi CV", exact: true }).click();
  await expect(page.getByRole("button", { name: "Adaptar mi CV a esta oferta" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar texto" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Abrir PDF" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});
