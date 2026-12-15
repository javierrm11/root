import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertLocalTestEnv, loadTestEnv, prepareTestRun, testServerEnv } from "../support/env";

const LOCAL = "http://127.0.0.1:54321";
const dirs: string[] = [];

/** Carpeta temporal con los .env que se le pasen. */
function project(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "root-env-"));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("guardia de producción (CA-2, CA-3)", () => {
  it.each(["https://abcd.supabase.co", "http://localhost.evil.com:54321", "http://192.168.1.10:54321", ""])(
    "rechaza %j",
    (url) => {
      expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: url })).toThrow("no es un Supabase local");
    },
  );

  it.each([LOCAL, "http://localhost:54321"])("acepta %s", (url) => {
    expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: url })).not.toThrow();
  });

  it.each(["VAPID_PRIVATE_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"])("rechaza %s con valor", (key) => {
    expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: LOCAL, [key]: "x" })).toThrow(
      "El push debe ir sin clave en test",
    );
  });

  // Spec 018: la clave de Google Places (de pago) tampoco puede estar en el entorno de test.
  it("rechaza GOOGLE_PLACES_API_KEY con valor (spec 018)", () => {
    expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: LOCAL, GOOGLE_PLACES_API_KEY: "AIza-real" })).toThrow("GOOGLE_PLACES_API_KEY");
  });

  it("acepta GOOGLE_PLACES_API_KEY vacía o ausente (spec 018)", () => {
    expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: LOCAL, GOOGLE_PLACES_API_KEY: "" })).not.toThrow();
    expect(() => assertLocalTestEnv({ NEXT_PUBLIC_SUPABASE_URL: LOCAL })).not.toThrow();
  });

  it("no hereda GOOGLE_PLACES_API_KEY de .env: sale vacía en el entorno de test (spec 018)", () => {
    const dir = project({
      ".env": "GOOGLE_PLACES_API_KEY=AIza-de-produccion\n",
      ".env.example": "NEXT_PUBLIC_SUPABASE_URL=\nGOOGLE_PLACES_API_KEY=\n",
      ".env.test": `NEXT_PUBLIC_SUPABASE_URL=${LOCAL}\n`,
    });
    expect(testServerEnv(dir).GOOGLE_PLACES_API_KEY).toBe("");
  });

  it("se niega a arrancar si .env.test trae GOOGLE_PLACES_API_KEY (spec 018)", () => {
    const dir = project({
      ".env.example": "NEXT_PUBLIC_SUPABASE_URL=\nGOOGLE_PLACES_API_KEY=\n",
      ".env.test": `NEXT_PUBLIC_SUPABASE_URL=${LOCAL}\nGOOGLE_PLACES_API_KEY=AIza-real\n`,
    });
    expect(() => testServerEnv(dir)).toThrow("GOOGLE_PLACES_API_KEY");
  });
});

describe("cargador de .env.test (CA-4, CA-5)", () => {
  it("no hereda nada de .env", () => {
    const dir = project({
      ".env": "NEXT_PUBLIC_SUPABASE_URL=https://prod.supabase.co\nVAPID_PRIVATE_KEY=x\n",
      ".env.example": "NEXT_PUBLIC_SUPABASE_URL=\nVAPID_PRIVATE_KEY=\n",
      ".env.test": `NEXT_PUBLIC_SUPABASE_URL=${LOCAL}\n`,
    });
    const env = loadTestEnv(dir);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(LOCAL);
    expect(env.VAPID_PRIVATE_KEY).toBe("");
  });

  it("define todas las claves de .env.example y pasa la guardia", () => {
    const dir = project({
      ".env.example": "# comentario\nNEXT_PUBLIC_SUPABASE_URL=\nVAPID_PRIVATE_KEY=\nVAPID_SUBJECT=mailto:x@y.z\nCRON_SECRET=\n",
      ".env.test": `NEXT_PUBLIC_SUPABASE_URL="${LOCAL}"\nCRON_SECRET=abc\n`,
    });
    const env = testServerEnv(dir);
    expect(Object.keys(env)).toEqual(
      expect.arrayContaining(["NEXT_PUBLIC_SUPABASE_URL", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "CRON_SECRET"]),
    );
    expect(env).toMatchObject({ NEXT_PUBLIC_SUPABASE_URL: LOCAL, VAPID_PRIVATE_KEY: "", VAPID_SUBJECT: "", CRON_SECRET: "abc" });
  });

  it("falla con un mensaje claro si falta .env.test", () => {
    expect(() => loadTestEnv(project({}))).toThrow("Falta .env.test: ejecuta npm run test:env");
  });
});

describe("globalSetup (CA-6)", () => {
  it("se para antes de ejecutar tests si la URL no es local", async () => {
    const dir = project({ ".env.test": "NEXT_PUBLIC_SUPABASE_URL=https://prod.supabase.co\n" });
    await expect(prepareTestRun(dir)).rejects.toThrow("no es un Supabase local");
  });

  it("dice cómo arrancar Supabase si no responde", async () => {
    const dir = project({ ".env.test": "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9\n" });
    await expect(prepareTestRun(dir)).rejects.toThrow("arráncalo con npm run db:start");
  });
});
