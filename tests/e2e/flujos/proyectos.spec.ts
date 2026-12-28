// Proyectos: cliente, proyecto, feature, horas, factura e idea (CA-20 a CA-24).
import { cifra, expect, ir, pastilla, seccion, sheet, test } from "../support/fixtures";
import { unique } from "../support/seed";

test("cliente → proyecto → feature → horas (CA-20, CA-21, CA-22)", async ({ page }) => {
  const client = unique("ACME");
  const project = unique("Web");
  const feature = unique("Carrito");

  await page.goto("/empresa/clientes");
  await page.getByRole("button", { name: "Añadir cliente" }).click();
  await sheet(page, "Nuevo cliente").getByLabel("Nombre o empresa").fill(client);
  await sheet(page, "Nuevo cliente").getByRole("button", { name: "Crear" }).click();
  await expect(page.getByText(client)).toBeVisible();

  await page.getByRole("navigation", { name: "Secciones de la empresa" }).getByRole("link", { name: "Proyectos", exact: true }).click();
  await page.getByRole("button", { name: "Añadir proyecto" }).click();
  const form = sheet(page, "Nuevo proyecto");
  await form.getByLabel("Nombre").fill(project);
  await form.getByLabel("Cliente").selectOption({ label: client });
  await form.getByLabel("Presupuesto (€)").fill("1000");
  await form.getByRole("button", { name: "Crear" }).click();
  const link = seccion(page, "En marcha").getByRole("link", { name: new RegExp(project) });
  await expect(link).toContainText("En curso");
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: project })).toBeVisible();
  await expect(page.getByText(client, { exact: true }).filter({ visible: true })).toBeVisible();

  // CA-21: la feature pasa de «Por hacer» a «En curso».
  const features = seccion(page, "Features");
  await features.getByRole("button", { name: "Añadir", exact: true }).click();
  const featureForm = sheet(page, "Nueva feature");
  await featureForm.getByLabel("Feature").fill(feature);
  await pastilla(featureForm, "Por hacer");
  await featureForm.getByRole("button", { name: "Guardar" }).click();
  const tab = (label: string) => features.getByRole("tab", { name: new RegExp(`^${label}`) });
  await expect(tab("Por hacer")).toContainText("1");
  await features.getByRole("button", { name: "Mover a En curso" }).click();
  await expect(tab("En curso")).toContainText("1");
  await expect(tab("Por hacer")).toContainText("0");
  await tab("En curso").click();
  await expect(features.getByText(feature)).toBeVisible();
  await expect(cifra(page, "Features")).toContainText("0/1");

  // CA-22: horas y €/hora real (presupuesto ÷ horas).
  const hours = seccion(page, "Horas");
  await hours.getByRole("button", { name: "Apuntar", exact: true }).click();
  const hoursForm = sheet(page, "Apuntar horas");
  await hoursForm.getByLabel("Horas", { exact: true }).fill("2.5");
  await hoursForm.getByLabel("Qué hiciste").fill("Pago con Stripe");
  await hoursForm.getByRole("button", { name: "Apuntar" }).click();
  const checkHours = async () => {
    await expect(hours).toContainText("Pago con Stripe");
    await expect(hours).toContainText("2,5 h");
    await expect(cifra(page, "Trabajadas")).toContainText("2,5 h");
    await expect(cifra(page, "€/hora real")).toContainText(/400\s€\/h/);
  };
  await checkHours();
  await page.reload();
  await checkHours();
  await expect(tab("En curso")).toContainText("1");

  await ir(page, "Hoy");
  await expect(seccion(page, "En marcha")).toContainText(project);
  await expect(seccion(page, "En marcha")).toContainText(`En curso: ${feature}`);
});

test("registrar una factura, cobrarla y verla en Finanzas (CA-23)", async ({ page, sembrar, hoy }) => {
  const client = await sembrar("clients", { name: unique("Cliente") });
  const project = await sembrar("projects", { name: unique("Tienda"), client_id: client.id, scope: "empresa" });
  await sembrar("time_entries", { project_id: project.id, day: hoy, hours: 2 });
  const number = unique("F");

  await page.goto(`/empresa/proyecto/${project.id}`);
  const invoices = seccion(page, "Facturas");
  await invoices.getByRole("button", { name: "Registrar" }).click();
  const form = sheet(page, "Registrar factura");
  await form.getByLabel("Importe (€)").fill("500");
  await form.getByLabel("Número").fill(number);
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(invoices).toContainText(number);
  await expect(invoices).toContainText("Por cobrar");
  await expect(seccion(page, "Ficha")).toContainText(/Facturado\s*500\s€/);
  await expect(cifra(page, "€/hora real")).toContainText(/250\s€\/h/);

  const status = invoices.getByRole("button", { name: "Cambiar estado de la factura" });
  await status.click();
  await expect(status).toHaveText("Cobrada");
  await page.reload();
  await expect(status).toHaveText("Cobrada");

  await page.getByRole("link", { name: "Empresa", exact: true }).filter({ visible: true }).first().click();
  await page.getByRole("link", { name: "Finanzas", exact: true }).click();
  await expect(cifra(page, "Facturado")).toContainText(/500\s€/);
  await expect(cifra(page, "Cobrado")).toContainText(/500\s€/);
  await expect(cifra(page, "Por cobrar")).toContainText(/\b0\s€/);
  await expect(seccion(page, "Balance")).toContainText(/Horas trabajadas\s*2\sh/);
});

test("una idea puntuada se convierte en proyecto (CA-24)", async ({ page }) => {
  const title = unique("App de apuntes");
  await page.goto("/proyectos/ideas");
  await page.getByRole("button", { name: "Nueva idea" }).click();
  const form = sheet(page, "Nueva idea");
  await form.getByLabel("La idea").fill(title);
  await expect(form.getByText("5,0")).toBeVisible();
  await form.getByRole("slider", { name: /Dolor del problema/ }).fill("10");
  await expect(form.getByText("5,9")).toBeVisible();
  await form.getByRole("button", { name: "Guardar idea" }).click();

  const idea = page.locator("details").filter({ hasText: title });
  await expect(idea.locator("summary")).toContainText("5,9");
  await idea.locator("summary").click();
  await idea.getByRole("button", { name: "Convertir en proyecto" }).click();
  await expect(page).toHaveURL(/\/proyectos\/proyecto\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(seccion(page, "Ficha")).toContainText("Propuesta");

  await page.waitForLoadState("networkidle");
  await page.goto("/proyectos/ideas");
  await idea.locator("summary").click();
  await expect(idea.getByRole("link", { name: "Ver proyecto" })).toBeVisible();
  await expect(idea.getByRole("button", { name: "Convertir en proyecto" })).toHaveCount(0);
});
