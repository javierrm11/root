import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { testServerEnv } from "./tests/support/env";

const PORT = 3100;
const DIST_DIR = ".next-e2e";
// Todas las claves de .env.example, con los valores de .env.test: Next no pisa las variables que
// ya existen, así que el .env de producción no se usa ni en el build ni en el servidor.
const env = { ...testServerEnv(), NEXT_DIST_DIR: DIST_DIR, TZ: "UTC" };
const skipBuild = process.env.E2E_SKIP_BUILD === "1" && existsSync(DIST_DIR);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/support/global-setup.ts",
  fullyParallel: true,
  // En un PC con poca memoria, Docker (Supabase) y varios navegadores a la vez dan timeouts: en local, de uno en uno.
  workers: process.env.CI ? 2 : 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  // Con la máquina cargada, una Server Action más el repintado puede pasar de 5 s.
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "movil", use: { ...devices["iPhone 15"] }, dependencies: ["setup"], timeout: 90_000 },
    {
      name: "escritorio",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
      dependencies: ["setup"],
      // Los flujos (spec 003) solo corren en el iPhone, que es como se usa la app.
      testIgnore: /flujos/,
    },
  ],
  webServer: {
    command: skipBuild ? `npx next start -p ${PORT}` : `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    env,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
  },
});
