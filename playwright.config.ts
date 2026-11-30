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
  globalSetup: "./tests/support/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "movil", use: { ...devices["iPhone 15"] }, dependencies: ["setup"] },
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } }, dependencies: ["setup"] },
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
