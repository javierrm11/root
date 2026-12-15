// Empresas cercanas (spec 018, CA-12 a CA-14): la pestaña «Empresas» de Empleo con las 10 más cercanas aún sin enviar, el correo
// de cada una con sus botones de copiar, «Marcar como enviada» y «No me interesa» (y «Volver a pendiente»), y «Buscar empresas»
// sin clave de Google (el servidor de e2e nunca la tiene: la guardia de tests lo exige). Las empresas las deja Google al buscar
// y el correo lo deja Claude por MCP: aquí se siembran. Solo corre en `movil`.
import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { alerta, expect, sheet, test } from "../support/fixtures";
import type { E2EUser } from "../support/e2e-user";
import { unique } from "../support/seed";

type Sembrar = (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>;

/** Siembra una empresa de `job_companies` con lo mínimo (las columnas de §6 de la spec) y lo que se indique. */
const empresa = (sembrar: Sembrar, fields: Record<string, unknown> = {}) =>
  sembrar("job_companies", {
    place_id: unique("place"),
    name: unique("Empresa"),
    address: "Calle Mayor 1, 14000 Córdoba",
    lat: 37.9,
    lng: -4.7,
    distance_km: 5.5,
    website: "https://example.com",
    phone: "957 00 00 00",
    maps_url: "https://maps.google.com/?cid=1",
    ...fields,
  });

/** El correo que dejó Claude: dirección, asunto y mensaje. */
const correo = (extra = "") => ({
  email_to: "rrhh@tecnova.example.com",
  email_subject: `Candidatura: desarrollo web${extra}`,
  email_body: `Hola,\n\nMe interesa colaborar con vosotros por mi experiencia con Node.js.\n\nAdjunto mi CV.\n\nUn saludo,\nAna${extra}`,
  email_at: new Date().toISOString(),
});

/** La tarjeta de una empresa: el ancestro más cercano a su nombre que lleva un botón de estado. */
const tarjeta = (page: Page, name: string) =>
  page
    .getByText(name, { exact: true })
    .first()
    .locator("xpath=ancestor::*[.//button[normalize-space(.)='Marcar como enviada' or normalize-space(.)='Volver a pendiente']][1]");

/** Pastilla de «?ver=» con su contador: «Enviadas 1». */
const pill = (page: Page, label: string, count: number) => page.getByRole("link", { name: new RegExp(`^${label}\\s*${count}$`) });
/** La misma pastilla, sin mirar el contador. */
const pillSin = (page: Page, label: string) => page.getByRole("link", { name: new RegExp(`^${label}\\b`) }).filter({ visible: true });

const posicion = async (locator: Locator) => (await locator.boundingBox())!.y;

/** Siembra el CV del usuario (la fila basta para que la app sepa que hay uno). */
async function sembrarCv(usuario: E2EUser) {
  const { error } = await usuario.db.from("resumes").insert({ file_path: `${usuario.id}/curriculum/${randomUUID()}.pdf`, file_name: "cv.pdf" });
  if (error) throw new Error(`No se pudo sembrar el CV: ${error.message}`);
}

test("CA-12: «Empresas» es una pestaña de Empleo, después de Currículum y Ofertas, y se llega sin recargar", async ({ page, sembrar }) => {
  await empresa(sembrar);
  await page.goto("/empleo/ofertas");
  const empresas = page.getByRole("link", { name: "Empresas", exact: true }).filter({ visible: true });
  await expect(page.getByRole("link", { name: "Currículum", exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ofertas", exact: true }).filter({ visible: true })).toBeVisible();
  await empresas.click();
  await expect(page).toHaveURL(/\/empleo\/empresas$/);
  await expect(empresas).toHaveAttribute("aria-current", "page");
  await page.waitForLoadState("networkidle");
});

test("CA-12: con 12 pendientes enseña solo las 10 más cercanas en orden de distancia con «Quedan 2 más»; «Marcar como enviada» la quita sin recargar, entra la undécima y persiste", async ({
  page,
  sembrar,
}) => {
  const nombres = Array.from({ length: 12 }, (_, i) => unique(`Empresa ${String(i + 1).padStart(2, "0")}`));
  // Se siembran en desorden (algunas con correo): el orden de la lista no depende del de inserción. La distancia de la n-ésima es n + 0,4 km.
  for (const i of [5, 11, 2, 8, 0, 9, 3, 10, 1, 7, 4, 6]) {
    await empresa(sembrar, { name: nombres[i], distance_km: i + 1.4, ...(i === 1 || i === 4 ? correo(` ${i}`) : {}) });
  }

  await page.goto("/empleo/empresas");
  const primeras = nombres.slice(0, 10).map((name) => tarjeta(page, name));
  for (const card of primeras) await expect(card).toBeVisible();
  // Solo las 10 más cercanas: la undécima y la duodécima no salen, y el aviso dice cuántas quedan.
  for (const name of nombres.slice(10)) await expect(page.getByText(name, { exact: true }), name).toHaveCount(0);
  await expect(page.getByText("Quedan 2 más")).toBeVisible();

  // En orden de distancia, de más cerca a más lejos, con la distancia en cada tarjeta.
  const ys: number[] = [];
  for (const card of primeras) ys.push(await posicion(card));
  for (let i = 1; i < ys.length; i++) expect(ys[i], `la ${i + 1}.ª va después de la ${i}.ª`).toBeGreaterThan(ys[i - 1]);
  await expect(primeras[0].getByText("a 1,4 km")).toBeVisible();
  await expect(primeras[9].getByText("a 10,4 km")).toBeVisible();
  await expect(pill(page, "Enviadas", 0)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // «Marcar como enviada» (sin recargar): la primera desaparece, entra la undécima y «Enviadas» cuenta 1.
  await primeras[0].getByRole("button", { name: "Marcar como enviada" }).click();
  await expect(page.getByText(nombres[0], { exact: true })).toHaveCount(0);
  await expect(tarjeta(page, nombres[10])).toBeVisible();
  await expect(page.getByText(nombres[11], { exact: true })).toHaveCount(0);
  await expect(page.getByText("Quedan 2 más")).toHaveCount(0);
  await expect(pill(page, "Enviadas", 1)).toBeVisible();
  for (const name of nombres.slice(1, 11)) await expect(tarjeta(page, name), name).toBeVisible();

  // Persiste al recargar.
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(tarjeta(page, nombres[10])).toBeVisible();
  await expect(page.getByText(nombres[0], { exact: true })).toHaveCount(0);
  await expect(pill(page, "Enviadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Y está en «Enviadas».
  await pill(page, "Enviadas", 1).click();
  await expect(page).toHaveURL(/ver=enviadas/);
  await expect(tarjeta(page, nombres[0])).toBeVisible();
  await expect(page.getByText(nombres[1], { exact: true })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});

test("CA-12: «Volver a pendiente» en «Enviadas» la devuelve a «Siguientes», en su sitio por distancia", async ({ page, sembrar }) => {
  const [cerca, media, lejos] = [unique("Cerca"), unique("Media"), unique("Lejos")];
  await empresa(sembrar, { name: media, distance_km: 20.5 });
  await empresa(sembrar, { name: lejos, distance_km: 40.5 });
  await empresa(sembrar, { name: cerca, distance_km: 2.5, status: "enviada", sent_at: new Date().toISOString() });

  await page.goto("/empleo/empresas");
  await expect(page.getByText(cerca, { exact: true })).toHaveCount(0);
  await pill(page, "Enviadas", 1).click();
  await expect(page).toHaveURL(/ver=enviadas/);
  await expect(tarjeta(page, cerca)).toBeVisible();
  await expect(page.getByText(media, { exact: true })).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  await tarjeta(page, cerca).getByRole("button", { name: "Volver a pendiente" }).click();
  await expect(page.getByText(cerca, { exact: true })).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  await pillSin(page, "Siguientes").click();
  await expect(tarjeta(page, cerca)).toBeVisible();
  await expect(tarjeta(page, media)).toBeVisible();
  await expect(tarjeta(page, lejos)).toBeVisible();
  expect(await posicion(tarjeta(page, cerca))).toBeLessThan(await posicion(tarjeta(page, media)));
  expect(await posicion(tarjeta(page, media))).toBeLessThan(await posicion(tarjeta(page, lejos)));
  await page.waitForLoadState("networkidle");
});

test("CA-12: «Pedir correos a Claude» abre «Pedir a Claude» con un mensaje que nombra ver_empresas y guardar_correos_empresas", async ({ page, sembrar }) => {
  // Que el enlace no salga de la app durante el test.
  await page.context().route("https://claude.ai/**", (route) => route.fulfill({ body: "Claude" }));
  await empresa(sembrar);

  await page.goto("/empleo/empresas");
  await page.getByRole("button", { name: "Pedir correos a Claude" }).click();
  const form = sheet(page, "Pedir a Claude").filter({ visible: true });
  const open = form.getByRole("link", { name: "Abrir en Claude" });
  await expect(open).toHaveAttribute("href", /^https:\/\/claude\.ai\/new\?q=Con%20root/);
  await expect(open).toHaveAttribute("href", /ver_empresas/);
  await expect(open).toHaveAttribute("href", /guardar_correos_empresas/);
  await page.waitForLoadState("networkidle");
});

test("CA-13: una empresa con correo enseña «Para», «Asunto» y «Mensaje» con sus botones de copiar y la nota del PDF; la que no lo tiene, «Aún sin correo»; las dos llevan «Marcar como enviada» y «No me interesa»", async ({
  page,
  sembrar,
}) => {
  const [conCorreo, sinCorreo] = [unique("Tecnova con correo"), unique("Pixel sin correo")];
  await empresa(sembrar, { name: conCorreo, distance_km: 3.2, website: "https://tecnova.example.com", phone: "957 11 22 33", address: "Avenida de Andalucía 7, Córdoba", ...correo() });
  await empresa(sembrar, { name: sinCorreo, distance_km: 9.9, website: "javascript:alert(1)" });

  await page.goto("/empleo/empresas");
  const [primera, segunda] = [tarjeta(page, conCorreo), tarjeta(page, sinCorreo)];
  await expect(primera).toBeVisible();
  await expect(segunda).toBeVisible();

  // Con correo: la dirección, el asunto y el mensaje, cada uno con su botón de copiar, la nota del PDF y «Correo listo».
  await expect(primera.getByText("Para", { exact: true })).toBeVisible();
  await expect(primera.getByText("Asunto", { exact: true })).toBeVisible();
  await expect(primera.getByText("Mensaje", { exact: true })).toBeVisible();
  await expect(primera.getByText("rrhh@tecnova.example.com")).toBeVisible();
  await expect(primera.getByText("Candidatura: desarrollo web")).toBeVisible();
  await expect(primera.getByText("Me interesa colaborar con vosotros por mi experiencia con Node.js.")).toBeVisible();
  for (const name of ["Copiar dirección", "Copiar asunto", "Copiar mensaje"]) await expect(primera.getByRole("button", { name, exact: true }), name).toBeVisible();
  await expect(primera.getByText("Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree")).toBeVisible();
  await expect(primera.getByText("Correo listo", { exact: true })).toBeVisible();
  await expect(primera.getByText("Aún sin correo")).toHaveCount(0);

  // Sin correo: «Aún sin correo», sin botones de copiar ni «Correo listo».
  await expect(segunda.getByText("Aún sin correo")).toBeVisible();
  for (const name of ["Copiar dirección", "Copiar asunto", "Copiar mensaje"]) await expect(segunda.getByRole("button", { name, exact: true }), name).toHaveCount(0);
  await expect(segunda.getByText("Correo listo")).toHaveCount(0);
  await expect(segunda.getByText("Adjunta tu CV en PDF")).toHaveCount(0);

  // Las dos llevan los dos botones de estado.
  for (const card of [primera, segunda]) {
    await expect(card.getByRole("button", { name: "Marcar como enviada" })).toBeVisible();
    await expect(card.getByRole("button", { name: "No me interesa" })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Marcar como enviada" })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "No me interesa" })).toHaveCount(2);
  await page.waitForLoadState("networkidle");
});

test("CA-13: cada tarjeta enseña su distancia, dirección y teléfono; la web solo es un enlace si es http(s), en pestaña nueva y con noopener", async ({ page, sembrar }) => {
  const [segura, rara] = [unique("Con web segura"), unique("Con web rara")];
  await empresa(sembrar, { name: segura, distance_km: 12.4, website: "https://tecnova.example.com/contacto", phone: "957 11 22 33", address: "Avenida de Andalucía 7, Córdoba" });
  await empresa(sembrar, { name: rara, distance_km: 15.5, website: "javascript:alert(1)", phone: null, address: null });

  await page.goto("/empleo/empresas");
  const [a, b] = [tarjeta(page, segura), tarjeta(page, rara)];
  await expect(a).toBeVisible();
  await expect(a.getByText("a 12,4 km")).toBeVisible();
  await expect(a.getByText("Avenida de Andalucía 7, Córdoba")).toBeVisible();
  await expect(a.getByText("957 11 22 33")).toBeVisible();
  const link = a.locator('a[href^="https://tecnova.example.com"]');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);

  await expect(b).toBeVisible();
  await expect(b.getByText("a 15,5 km")).toBeVisible();
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});

test("CA-14: sin clave de Google, «Buscar empresas» enseña el error dentro de la pantalla (sin alert ni «Algo ha fallado») y la lista sigue ahí", async ({ page, sembrar }) => {
  const name = unique("Ya guardada");
  await empresa(sembrar, { name, distance_km: 4.5 });

  await page.goto("/empleo/empresas");
  await expect(tarjeta(page, name)).toBeVisible();
  await page.getByRole("button", { name: "Buscar empresas", exact: true }).first().click();

  await expect(alerta(page)).toContainText("Falta la clave de Google Places");
  await expect(alerta(page)).not.toContainText("AIza");
  await expect(page).toHaveURL(/\/empleo\/empresas$/);
  await expect(tarjeta(page, name)).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-14: sin ninguna empresa, la pantalla explica qué hacer y «Buscar empresas» da el mismo error", async ({ page }) => {
  await page.goto("/empleo/empresas");
  await expect(page.getByRole("button", { name: "Buscar empresas", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar como enviada" })).toHaveCount(0);

  await page.getByRole("button", { name: "Buscar empresas", exact: true }).first().click();
  await expect(alerta(page)).toContainText("Falta la clave de Google Places");
  await page.waitForLoadState("networkidle");
});

test("CA-14: «No me interesa» la saca de «Siguientes», aparece en «Descartadas» y «Volver a pendiente» la devuelve a «Siguientes»", async ({ page, sembrar }) => {
  const [cerca, lejos] = [unique("Más cerca"), unique("Más lejos")];
  await empresa(sembrar, { name: cerca, distance_km: 3.3 });
  await empresa(sembrar, { name: lejos, distance_km: 8.8 });

  await page.goto("/empleo/empresas");
  await expect(tarjeta(page, cerca)).toBeVisible();
  await expect(pill(page, "Descartadas", 0)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Descartar: sale de «Siguientes» (sin recargar) y la otra se queda.
  await tarjeta(page, cerca).getByRole("button", { name: "No me interesa" }).click();
  await expect(page.getByText(cerca, { exact: true })).toHaveCount(0);
  await expect(tarjeta(page, lejos)).toBeVisible();
  await expect(pill(page, "Descartadas", 1)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // En «Descartadas» aparece, con «Volver a pendiente» (y ya no con «Marcar como enviada»).
  await pill(page, "Descartadas", 1).click();
  await expect(page).toHaveURL(/ver=descartadas/);
  await expect(tarjeta(page, cerca)).toBeVisible();
  await expect(page.getByText(lejos, { exact: true })).toHaveCount(0);
  await expect(tarjeta(page, cerca).getByRole("button", { name: "Volver a pendiente" })).toBeVisible();
  await expect(tarjeta(page, cerca).getByRole("button", { name: "Marcar como enviada" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  // Persiste al recargar.
  await page.reload();
  await expect(tarjeta(page, cerca)).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Deshacer: sale de «Descartadas» y vuelve a «Siguientes», de nuevo la primera por distancia.
  await tarjeta(page, cerca).getByRole("button", { name: "Volver a pendiente" }).click();
  await expect(page.getByText(cerca, { exact: true })).toHaveCount(0);
  await expect(pill(page, "Descartadas", 0)).toBeVisible();
  await page.waitForLoadState("networkidle");

  await pillSin(page, "Siguientes").click();
  await expect(tarjeta(page, cerca)).toBeVisible();
  await expect(tarjeta(page, lejos)).toBeVisible();
  expect(await posicion(tarjeta(page, cerca))).toBeLessThan(await posicion(tarjeta(page, lejos)));
  await page.waitForLoadState("networkidle");
});

test("CA-12: sin CV subido la pantalla avisa de subirlo", async ({ page, sembrar }) => {
  await empresa(sembrar);
  await page.goto("/empleo/empresas");
  await expect(page.getByText(/Sube tu CV/)).toBeVisible();
  await page.waitForLoadState("networkidle");
});

test("CA-12: con el CV subido no sale el aviso de subirlo", async ({ page, sembrar, usuario }) => {
  await sembrarCv(usuario);
  await empresa(sembrar);
  await page.goto("/empleo/empresas");
  await expect(page.getByRole("button", { name: "Buscar empresas", exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Sube tu CV/)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});
