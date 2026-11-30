// globalSetup de integración y de e2e: guardia de producción y Supabase local arrancado.
import { prepareTestRun } from "./env";

export default async function globalSetup() {
  await prepareTestRun();
}
