// Las rutas /api no pasan por el login: cada una se autentica sola (CA-61).
import { expect, test } from "@playwright/test";

test("MCP con un secreto malo da 404 y el cron sin cabecera da 401", async ({ request }) => {
  const mcp = await request.post("/api/mcp/secreto-malo", { data: {}, maxRedirects: 0 });
  expect(mcp.status()).toBe(404);
  const cron = await request.get("/api/cron/notificaciones", { maxRedirects: 0 });
  expect(cron.status()).toBe(401);
});
