// Empresas cercanas (spec 018): qué empresas toca contactar ahora, qué pestaña se enseña y la edad de los datos de Google.
// Puro (sin servidor): lo usan la pantalla, el MCP y los tests.
import { daysBetween, todayISO } from "@/lib/dates";
import type { CompanyStatus } from "@/lib/constants";
import { COMPANY_BATCH } from "./companies-input";

/** Lo mínimo de una empresa para ordenarla y contarla. */
type Sortable = { name: string; distance_km: number; status: CompanyStatus };

/** Pasados estos días, los datos de Google (web, teléfono y coordenadas) se avisan como viejos (D-043). */
export const DATA_STALE_DAYS = 30;

/** Las siguientes empresas a las que enviar el CV: las pendientes por distancia ascendente (a igualdad, por nombre), como mucho `n`. */
export function nextCompanies<T extends Sortable>(rows: readonly T[], n = COMPANY_BATCH): T[] {
  return rows
    .filter((row) => row.status === "pendiente")
    .sort((a, b) => a.distance_km - b.distance_km || a.name.localeCompare(b.name, "es"))
    .slice(0, Math.max(0, n));
}

export const COMPANY_VIEWS = ["siguientes", "enviadas", "descartadas"] as const;
export type CompanyView = (typeof COMPANY_VIEWS)[number];

/** La pastilla de `?ver=`: lo que no sea válido cae en «siguientes». */
export function companyView(value: string | null | undefined): CompanyView {
  return COMPANY_VIEWS.find((view) => view === value) ?? "siguientes";
}

/** La vista a la que pertenece cada estado. */
export const VIEW_OF_STATUS: Record<CompanyStatus, CompanyView> = { pendiente: "siguientes", enviada: "enviadas", descartada: "descartadas" };

/** Los contadores de las tres pastillas: todas las pendientes (no solo las 10 que se enseñan), las enviadas y las descartadas. */
export function countByView(rows: ReadonlyArray<{ status: CompanyStatus }>): Record<CompanyView, number> {
  const counts: Record<CompanyView, number> = { siguientes: 0, enviadas: 0, descartadas: 0 };
  for (const row of rows) counts[VIEW_OF_STATUS[row.status]] += 1;
  return counts;
}

/** Días enteros (en día de Madrid) desde que se trajeron los datos de Google. `today` es `todayISO()` (se pasa para no leer la hora aquí). */
export function dataAgeDays(fetchedAt: string, today: string): number {
  return daysBetween(todayISO(new Date(fetchedAt)), today);
}
