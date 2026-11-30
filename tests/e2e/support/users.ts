// Usuarios fijos de los e2e (los crea npm run test:env) y sus sesiones guardadas.
import { loadTestEnv } from "../../support/env";

const env = loadTestEnv();

export const OWNER = { email: env.ROOT_EMAIL, password: env.ROOT_PASSWORD, state: "playwright/.auth/dueno.json" };
export const PAREJA = { email: env.PAREJA_EMAIL, password: env.PAREJA_PASSWORD, state: "playwright/.auth/pareja.json" };
export const TEST_ENV = env;
