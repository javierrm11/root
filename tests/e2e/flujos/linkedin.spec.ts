// Pestaña «LinkedIn» de Contenido (spec 015, CA-14 a CA-16): vacía, con posts (orden, chips, imagen y texto con sus
// líneas en blanco) y copiar, marcar como publicado o pendiente y borrar. Los posts los deja Claude por MCP: aquí se siembran.
import { createCanvas } from "@napi-rs/canvas";
import type { Locator, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { capitalize, formatDay } from "../../../src/lib/dates";
import { expect, test } from "../support/fixtures";
import type { E2EUser } from "../support/e2e-user";
import { unique } from "../support/seed";

const EMPTY = "Aún no hay publicaciones de LinkedIn. Claude las deja aquí cuando le pides un post o cuando de lo que habláis sale uno bueno.";
const PARAGRAPHS = ["Primer párrafo con gancho en la primera línea.", "Segundo párrafo, corto y claro.", "¿Y tú qué opinas? #programación #ia"];
const BODY = PARAGRAPHS.join("\n\n");
const REASON = "Martes a primera hora: es cuando más gente de tu sector abre LinkedIn.";

/** El momento recomendado tal como lo enseña la tarjeta: «Mar 15 dic · 14:30». */
const cuando = (day: string, time: string) => `${capitalize(formatDay(day))} · ${time}`;

/** Siembra un post; con `image` sube antes un PNG pequeño a su carpeta de Storage, como hace Claude. */
async function post(
  usuario: E2EUser,
  sembrar: (table: string, fields: Record<string, unknown>) => Promise<{ id: string }>,
  fields: Record<string, unknown> & { image?: string },
) {
  const { image, ...rest } = fields;
  let picture: Record<string, unknown> = {};
  if (image) {
    const path = `${usuario.id}/linkedin/${randomUUID()}.png`;
    const { error } = await usuario.db.storage.from("files").upload(path, createCanvas(40, 20).toBuffer("image/png"), { contentType: "image/png" });
    if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
    picture = { image_path: path, image_alt: image };
  }
  return sembrar("linkedin_posts", { body: BODY, publish_time: "14:30", ...picture, ...rest });
}

/** La tarjeta de un post por su título: el ancestro más alto que contiene un solo botón «Borrar». */
const tarjeta = (page: Page, title: string) =>
  page.getByText(title, { exact: true }).first().locator("xpath=ancestor::*[count(.//button[normalize-space()='Borrar'])=1][last()]");

const posicion = async (locator: Locator) => (await locator.boundingBox())!.y;

test("CA-14: sin posts, la barra de Contenido suma «LinkedIn» y la pestaña enseña el estado vacío", async ({ page }) => {
  await page.goto("/contenido");
  const tabs = page.getByRole("navigation", { name: "Secciones de contenido" });
  await expect(tabs.getByRole("link")).toHaveText(["Calendario", "Pipeline", "Ideas", "LinkedIn"]);

  await tabs.getByRole("link", { name: "LinkedIn", exact: true }).click();
  await expect(page).toHaveURL(/\/contenido\/linkedin$/);
  await expect(tabs.getByRole("link", { name: "LinkedIn", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar texto" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});

test("CA-15: el pendiente sale antes que el publicado, con título, estado, día y hora, motivo, imagen y el texto con sus líneas en blanco", async ({
  page,
  sembrar,
  usuario,
  dia,
}) => {
  const [pending, published] = [unique("Pendiente"), unique("Publicado")];
  const day = dia(2);
  await post(usuario, sembrar, { title: pending, publish_date: day, reason: REASON, image: "Cifra grande sobre fondo azul" });
  // El publicado se siembra primero y con un día anterior: el orden de la lista no depende del orden de inserción.
  await post(usuario, sembrar, { title: published, publish_date: dia(-3), published_at: new Date().toISOString() });

  await page.goto("/contenido/linkedin");
  const first = tarjeta(page, pending);
  const second = tarjeta(page, published);
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  expect(await posicion(first), "el pendiente va arriba").toBeLessThan(await posicion(second));

  // La tarjeta del pendiente.
  await expect(first.getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(first).toContainText(cuando(day, "14:30"));
  await expect(first).toContainText(REASON);
  const image = first.getByRole("img", { name: "Cifra grande sobre fondo azul" });
  await image.scrollIntoViewIfNeeded();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const open = first.getByRole("link", { name: "Abrir imagen" });
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("href", /^https?:\/\//);

  const text = first.getByText(PARAGRAPHS[0]);
  await expect(text).toBeVisible();
  const inner = await text.evaluate((el) => (el as HTMLElement).innerText);
  expect(inner).toContain("\n\n");
  for (const paragraph of PARAGRAPHS) expect(inner).toContain(paragraph);
  expect(inner.trim()).toBe(BODY);
  await expect(first.getByRole("button", { name: "Copiar texto" })).toBeVisible();
  await expect(first.getByRole("button", { name: "Marcar como publicado" })).toBeVisible();
  await expect(first.getByRole("button", { name: "Borrar" })).toBeVisible();

  // La tarjeta del publicado.
  await expect(second.getByText("Publicado", { exact: true })).toBeVisible();
  await expect(second.getByText("Pendiente", { exact: true })).toHaveCount(0);
  await expect(second.getByRole("button", { name: "Marcar como pendiente" })).toBeVisible();
  await expect(second.getByRole("img")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
});

test("CA-15: un pendiente con el día ya pasado sale con el chip «Pasó el día», y los pendientes van antes que los publicados", async ({
  page,
  sembrar,
  usuario,
  dia,
}) => {
  const [lost, next, done] = [unique("Perdido"), unique("Próximo"), unique("Hecho")];
  await post(usuario, sembrar, { title: done, publish_date: dia(-6), published_at: new Date().toISOString() });
  await post(usuario, sembrar, { title: lost, publish_date: dia(-2) });
  await post(usuario, sembrar, { title: next, publish_date: dia(4) });

  await page.goto("/contenido/linkedin");
  await expect(tarjeta(page, lost).getByText("Pasó el día", { exact: true })).toBeVisible();
  await expect(tarjeta(page, lost).getByText("Pendiente", { exact: true })).toHaveCount(0);
  await expect(tarjeta(page, next).getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(tarjeta(page, done).getByText("Publicado", { exact: true })).toBeVisible();

  const published = await posicion(tarjeta(page, done));
  expect(await posicion(tarjeta(page, lost))).toBeLessThan(published);
  expect(await posicion(tarjeta(page, next))).toBeLessThan(published);
  await page.waitForLoadState("networkidle");
});

test("CA-16: copiar, marcar como publicado y como pendiente (persiste) y borrar con confirmación", async ({ page, sembrar, usuario, dia }) => {
  const title = unique("Mi post");
  await post(usuario, sembrar, { title, publish_date: dia(1), reason: REASON });

  // El portapapeles puede no estar disponible en WebKit: se sustituye por uno que guarda lo que se copia.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => void ((window as unknown as { __copiado: string }).__copiado = text) },
    });
  });
  const confirms: string[] = [];
  page.on("dialog", (dialog) => {
    if (dialog.type() === "confirm") confirms.push(dialog.message());
  });

  await page.goto("/contenido/linkedin");
  const card = () => tarjeta(page, title);
  await expect(card().getByText("Pendiente", { exact: true })).toBeVisible();

  // Copiar: el botón confirma «Copiado» y lo copiado es el texto exacto, con sus líneas en blanco.
  await card().getByRole("button", { name: "Copiar texto" }).click();
  await expect(card().getByRole("button", { name: "Copiado" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __copiado: string }).__copiado)).toBe(BODY);

  // Marcar como publicado: tras recargar sigue publicado y el botón ofrece volver a pendiente.
  await card().getByRole("button", { name: "Marcar como publicado" }).click();
  await expect(card().getByText("Publicado", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(card().getByText("Publicado", { exact: true })).toBeVisible();
  await expect(card().getByRole("button", { name: "Marcar como pendiente" })).toBeVisible();
  await expect(card().getByRole("button", { name: "Marcar como publicado" })).toHaveCount(0);

  // Y de vuelta a pendiente.
  await card().getByRole("button", { name: "Marcar como pendiente" }).click();
  await expect(card().getByText("Pendiente", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(card().getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(card().getByRole("button", { name: "Marcar como publicado" })).toBeVisible();

  // Borrar: pide confirmación, la tarjeta desaparece y vuelve el estado vacío (también tras recargar).
  await card().getByRole("button", { name: "Borrar" }).click();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  expect(confirms).toEqual([`¿Borrar «${title}»?`]);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
});

test("spec 023, CA-15: con LinkedIn conectado se programa un post y se le quita la programación", async ({ page, sembrar, usuario, dia }) => {
  const title = unique("Programable");
  // La cuenta se siembra: programar no habla con LinkedIn.
  await sembrar("linkedin_accounts", {
    name: "Persona",
    member_urn: "urn:li:person:e2e",
    token: "v1.x.y.z",
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });
  await post(usuario, sembrar, { title, publish_date: dia(2) });

  await page.goto("/contenido/linkedin");
  const card = () => tarjeta(page, title);
  await card().getByRole("button", { name: "Programar", exact: true }).click();
  await expect(card().getByText("Programado", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(card().getByText("Programado", { exact: true })).toBeVisible();
  await card().getByRole("button", { name: "Quitar programación" }).click();
  await expect(card().getByText("Pendiente", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
});
