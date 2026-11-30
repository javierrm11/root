// setupFiles de integración: carga `.env.test` en process.env antes de importar la app
// (lib/env.ts y lib/push.ts leen las variables al importarse).
import { applyTestEnv } from "./env";

applyTestEnv();
