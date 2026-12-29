import { afterEach, describe, expect, it, vi } from "vitest";
import { exchangeCode } from "./linkedin-api";

const keys = { id: "id", secret: "secreto" };
const connect = () => exchangeCode("codigo", "https://app.example/api/linkedin/callback", keys);
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (...responses: Response[]) => {
  const fetch = vi.fn();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetch);
};

describe("conectar LinkedIn: en qué paso falla", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("claves de la app mal puestas", async () => {
    answer(reply({ error: "invalid_client", error_description: "Client authentication failed" }, 401));
    await expect(connect()).rejects.toMatchObject({ step: "claves" });
  });

  it("código rechazado", async () => {
    answer(reply({ error: "invalid_grant" }, 400));
    await expect(connect()).rejects.toMatchObject({ step: "permiso" });
  });

  it("sin acceso al perfil", async () => {
    answer(reply({ access_token: "t", expires_in: 60 }), reply({}, 403));
    await expect(connect()).rejects.toMatchObject({ step: "perfil" });
  });
});
