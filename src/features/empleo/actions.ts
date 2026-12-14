"use server";

import { redirect } from "next/navigation";
import { invalid, mutate, type ActionResult } from "@/lib/actions";
import { JOB_SOURCES, JOB_STATUS, keysOf } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { oneOf, optText, text } from "@/lib/form";
import { JobOfferInput } from "./input";
import { NOT_FOUND, insertOffers } from "./offers";

// Lo que el usuario hace con las ofertas en la app (spec 016). Claude no cambia el estado ni borra: lo hace el usuario.

/**
 * «Añadir una oferta» a mano: entra como «nueva», con fecha de publicación de hoy (la oferta que añades es de hoy; así pasa la
 * misma validación que las de Claude) y respeta la misma clave que las de Claude (no se repite).
 */
export async function addOffer(fd: FormData): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const parsed = JobOfferInput.safeParse({
      titulo: text(fd, "title"),
      empresa: text(fd, "company"),
      fuente: oneOf(fd, "source", keysOf(JOB_SOURCES), "otro"),
      url: optText(fd, "url") ?? undefined,
      ubicacion: optText(fd, "location") ?? undefined,
      salario: optText(fd, "salary") ?? undefined,
      descripcion: optText(fd, "description") ?? undefined,
      contacto: optText(fd, "contact") ?? undefined,
      publicada: todayISO(),
    });
    if (!parsed.success) return invalid(parsed.error.issues[0].message);
    const result = await insertOffers(supabase, [parsed.data]);
    if ("error" in result) return invalid(result.error);
    if (!result.guardadas.length) return invalid("Ya tienes esta oferta");
  });
}

/** Cambia el estado de una oferta: nueva, aplicada o descartada (RLS: de una id ajena no encuentra nada). */
export async function setOfferStatus(id: string, status: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const next = keysOf(JOB_STATUS).find((key) => key === status);
    if (!next) return invalid("El estado no es válido");
    const { data, error } = await supabase.from("job_offers").update({ status: next }).eq("id", id).select("id");
    if (error) return { error };
    if (!data?.length) return invalid(NOT_FOUND);
  });
}

/** Borra la oferta. Solo la fila: ya no se guarda ningún PDF (el CV adaptado es texto) y Storage no se toca. */
export async function deleteOffer(id: string): Promise<ActionResult> {
  return mutate(async ({ supabase }) => {
    const { data, error } = await supabase.from("job_offers").delete().eq("id", id).select("id");
    if (error) return { error };
    if (!data?.length) return invalid(NOT_FOUND);
  });
}

/** «Borrar oferta» de la ficha: la borra y vuelve a la lista (la ficha ya no existe). */
export async function deleteOfferAndLeave(id: string): Promise<ActionResult> {
  const result = await deleteOffer(id);
  if (result?.error) return result;
  redirect("/empleo/ofertas");
}
