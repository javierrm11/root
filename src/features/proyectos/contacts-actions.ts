"use server";

import { invalid, mutate, upsert } from "@/lib/actions";
import { CONTACT_KINDS, keysOf } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { oneOf, optText, text } from "@/lib/form";
import { validStage } from "./contacts";

const NOT_FOUND = "Contacto no encontrado";

export async function saveContact(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const name = text(fd, "name");
    if (!name) return invalid("Pon el nombre del negocio");
    const kind = oneOf(fd, "kind", keysOf(CONTACT_KINDS), "venta");
    return upsert(supabase, "contacts", id, {
      name,
      kind,
      stage: validStage(kind, text(fd, "stage")),
      phone: optText(fd, "phone"),
      web: optText(fd, "web"),
      next_call: optText(fd, "next_call"),
      notes: optText(fd, "notes"),
    });
  });
}

/** Apunta una llamada hecha hoy. Si era la llamada pendiente, quita la fecha. */
export async function logCall(id: string) {
  return mutate(async ({ supabase }) => {
    const today = todayISO();
    const { data: contact, error } = await supabase.from("contacts").select("next_call").eq("id", id).maybeSingle();
    if (error) return { error };
    if (!contact) return invalid(NOT_FOUND);
    const { error: insertError } = await supabase.from("contact_calls").insert({ contact_id: id, day: today });
    if (insertError) return { error: insertError };
    if (contact.next_call && contact.next_call <= today) return supabase.from("contacts").update({ next_call: null }).eq("id", id);
  });
}

export async function setContactStage(id: string, stage: string) {
  return mutate(async ({ supabase }) => {
    const { data: contact, error } = await supabase.from("contacts").select("kind").eq("id", id).maybeSingle();
    if (error) return { error };
    if (!contact) return invalid(NOT_FOUND);
    return supabase.from("contacts").update({ stage: validStage(contact.kind, stage) }).eq("id", id);
  });
}

/** Da de alta el negocio en Clientes, con su teléfono y sus notas. No lo repite si ya está. */
export async function contactToClient(id: string) {
  return mutate(async ({ supabase }) => {
    const { data: contact, error } = await supabase.from("contacts").select("name, phone, notes").eq("id", id).maybeSingle();
    if (error) return { error };
    if (!contact) return invalid(NOT_FOUND);
    const { data: existing } = await supabase.from("clients").select("id").eq("name", contact.name).limit(1);
    if (existing?.length) return invalid("Ya está en Clientes");
    return supabase.from("clients").insert({ name: contact.name, contact: contact.phone, notes: contact.notes });
  });
}
