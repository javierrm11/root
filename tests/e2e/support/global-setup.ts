// Guardia de producción, Supabase local arrancado y limpieza de usuarios e2e huérfanos.
import { prepareTestRun } from "../../support/env";
import { removeOrphans } from "./e2e-user";

export default async function globalSetup() {
  await prepareTestRun();
  await removeOrphans();
}
