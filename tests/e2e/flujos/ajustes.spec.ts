// Ajustes: sin claves, interruptores, tema, conector de Claude y sesión (CA-37 a CA-41).
import { expect as baseExpect, test as base } from "@playwright/test";
import { expect, seccion, test } from "../support/fixtures";
import { clientFor } from "../support/seed";
import { OWNER, TEST_ENV } from "../support/users";

test("sin claves de IA ni push, y los interruptores persisten (CA-37)", async ({ page }) => {
  await page.goto("/ajustes");
  await expect(seccion(page, "IA · Gemini")).toContainText("Sin clave");
  const notifications = seccion(page, "Notificaciones");
  await expect(notifications).toContainText("Faltan las claves VAPID en .env");
  const tomorrow = notifications.getByRole("button", { name: /^Lo de mañana/ });
  await expect(tomorrow).toHaveAttribute("aria-pressed", "true");
  await tomorrow.click();
  await expect(tomorrow).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(tomorrow).toHaveAttribute("aria-pressed", "false");
  await expect(notifications.getByRole("button", { name: /^Entreno del día/ })).toHaveAttribute("aria-pressed", "false");
});

test("la paleta y el modo se guardan en el dispositivo (CA-38)", async ({ page }) => {
  await page.goto("/ajustes");
  const palette = page.getByRole("radio", { name: "Bosque y ámbar" });
  const mode = page.getByRole("radio", { name: "Oscuro suave" });
  const check = async () => {
    await expect(page.locator("html")).toHaveAttribute("data-palette", "bosque");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await expect(palette).toHaveAttribute("aria-checked", "true");
    await expect(mode).toHaveAttribute("aria-checked", "true");
  };
  await palette.click();
  await mode.click();
  await check();
  await page.reload();
  await check();
});

test("crear y cambiar el conector de Claude (CA-39)", async ({ page, request }) => {
  await page.goto("/ajustes");
  const section = seccion(page, "Claude · conector MCP");
  const code = section.locator("code");
  const initialize = async (url: string) =>
    (
      await request.post(new URL(url).pathname, {
        headers: { accept: "application/json, text/event-stream" },
        data: {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } },
        },
      })
    ).status();

  await section.getByRole("button", { name: "Crear mi conector" }).click();
  await expect(code).toHaveText(/\/api\/mcp\/[0-9a-f]{48}$/);
  const first = (await code.textContent())!;
  expect(await initialize(first)).toBe(200);

  await section.getByRole("button", { name: "Cambiar URL" }).click();
  await expect(code).not.toHaveText(first);
  const second = (await code.textContent())!;
  expect(second).toMatch(/\/api\/mcp\/[0-9a-f]{48}$/);
  expect(await initialize(second)).toBe(200);
  expect(await initialize(first)).toBe(404);
});

test("cerrar sesión saca solo a este dispositivo (CA-40)", async ({ page, usuario }) => {
  const otherDevice = await clientFor(usuario);
  await page.goto("/ajustes");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  expect((await otherDevice.auth.refreshSession()).error).toBeNull();
});

base.describe("el dueño", () => {
  base.use({ storageState: OWNER.state });

  base("ve su conector, sin botones para crearlo o cambiarlo (CA-41)", async ({ page }) => {
    await page.goto("/ajustes");
    const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Claude · conector MCP" }) });
    await baseExpect(section).toContainText("Listo");
    await baseExpect(section.locator("code")).toHaveText(new RegExp(`/api/mcp/${TEST_ENV.MCP_SECRET}$`));
    await baseExpect(section.getByRole("button", { name: "Crear mi conector" })).toHaveCount(0);
    await baseExpect(section.getByRole("button", { name: "Cambiar URL" })).toHaveCount(0);
  });
});
