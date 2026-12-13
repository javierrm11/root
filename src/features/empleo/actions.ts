"use server";

// STUB del tester (spec 016): T3 lo sustituye entero. No es código de producción.
import type { ActionResult } from "@/lib/actions";

export async function addOffer(_fd: FormData): Promise<ActionResult> {
  throw new Error("no implementado");
}
export async function setOfferStatus(_id: string, _status: string): Promise<ActionResult> {
  throw new Error("no implementado");
}
export async function deleteOffer(_id: string): Promise<ActionResult> {
  throw new Error("no implementado");
}
