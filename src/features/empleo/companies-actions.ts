"use server";

import { z } from "zod";
import { invalid, mutate, type ActionResult } from "@/lib/actions";
import { COMPANY_STATUS, keysOf } from "@/lib/constants";
import { NOT_FOUND, searchCompanies } from "./companies";

// Lo que el usuario hace con las empresas cercanas en la app (spec 018). Claude no busca ni cambia el estado: lo hace el usuario.

/** «Buscar empresas»: consulta Google Places y guarda las empresas cercanas. Si algo falla, no guarda nada y devuelve el error. */
export async function findCompanies(): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const result = await searchCompanies(supabase);
    if ("error" in result) return invalid(result.error);
  });
}

/**
 * Cambia el estado de una empresa: «enviada» apunta cuándo, «pendiente» (volver a pendiente) quita esa fecha y «descartada» no la
 * toca. RLS: de una id ajena no encuentra nada.
 */
export async function setCompanyStatus(id: string, status: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    if (!z.string().uuid().safeParse(id).success) return invalid(NOT_FOUND);
    const next = keysOf(COMPANY_STATUS).find((key) => key === status);
    if (!next) return invalid("El estado no es válido");
    const fields = next === "enviada" ? { status: next, sent_at: new Date().toISOString() } : next === "pendiente" ? { status: next, sent_at: null } : { status: next };
    const { data, error } = await supabase.from("job_companies").update(fields).eq("id", id).select("id");
    if (error) return { error };
    if (!data?.length) return invalid(NOT_FOUND);
  });
}
