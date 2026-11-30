import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Nada de cargar .env: los tests solo leen .env.test (tests/support/env.ts).
  envDir: false,
  resolve: {
    alias: {
      "@": path("./src"),
      "server-only": path("./tests/support/server-only.ts"),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "tests/unit/**/*.test.ts"],
          environment: "node",
          // Como Vercel: el proceso en UTC. Las fechas se prueban también con Madrid (dates.test.ts).
          env: { TZ: "UTC" },
        },
      },
      {
        extends: true,
        test: {
          name: "integ",
          include: ["tests/integ/**/*.test.ts"],
          environment: "node",
          env: { TZ: "UTC" },
          globalSetup: ["tests/support/global-setup.ts"],
          setupFiles: ["tests/support/setup-integ.ts"],
          // En serie: el cron recorre todos los usuarios y los archivos comparten la base de datos.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
