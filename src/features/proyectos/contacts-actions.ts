"use server";

import type { z } from "zod";
import { invalid, mutate, upsert } from "@/lib/actions";
import { CONTACT_KINDS, keysOf } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { oneOf, optText, text } from "@/lib/form";
import type { Contact } from "@/lib/types";
import { CONTACT_STAGES, validStage } from "./contacts";
import { ContactsInput } from "./contacts-input";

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

/**
 * Crea o edita contactos (lo usa Claude por MCP). Lo valida todo antes de escribir, no borra nada,
 * las notas se añaden debajo y un nombre repetido del mismo tipo se omite.
 */
export async function saveContacts(input: z.input<typeof ContactsInput>) {
  const saved: Array<{ id: string; nombre: string; fase: string }> = [];
  const skipped: string[] = [];
  const result = await mutate(async ({ supabase }) => {
    // Se valida otra vez: una Server Action se puede llamar desde el navegador.
    const parsed = ContactsInput.safeParse(input);
    if (!parsed.success) return invalid("Los contactos no son válidos");
    const { data, error } = await supabase.from("contacts").select("id, name, kind, stage, notes");
    if (error) return { error };
    const existing = data as Array<Pick<Contact, "id" | "name" | "kind" | "stage" | "notes">>;
    const seen = new Set(existing.map((c) => `${c.kind}·${c.name.trim().toLowerCase()}`));

    const plan = [];
    for (const c of parsed.data) {
      const current = c.id ? existing.find((e) => e.id === c.id) : undefined;
      if (c.id && !current) return invalid(NOT_FOUND);
      const name = c.nombre ?? current?.name;
      if (!name) return invalid("A un contacto nuevo le falta el nombre");
      const kind = c.tipo ?? current?.kind ?? "venta";
      const stage = c.fase ?? current?.stage ?? "por_llamar";
      if (!CONTACT_STAGES[kind].some((s) => s.key === stage)) return invalid(`La fase «${stage}» no es de ${kind}`);
      const notes = [current?.notes, c.nota].filter(Boolean).join("\n\n") || null;
      if (notes && notes.length > 8000) return invalid(`Las notas de «${name}» pasan de 8000 letras`);
      const key = `${kind}·${name.trim().toLowerCase()}`;
      if (!current && seen.has(key)) {
        skipped.push(name);
        continue;
      }
      seen.add(key);
      const fields = {
        name,
        kind,
        stage,
        notes,
        ...(c.telefono !== undefined && { phone: c.telefono || null }),
        ...(c.web !== undefined && { web: c.web }),
        ...(c.proxima_llamada !== undefined && { next_call: c.proxima_llamada }),
      };
      plan.push({ id: current?.id, fields, called: c.llamada_hecha });
    }

    for (const { id, fields, called } of plan) {
      const query = id ? supabase.from("contacts").update(fields).eq("id", id) : supabase.from("contacts").insert(fields);
      const { data: row, error: writeError } = await query.select("id").single();
      if (writeError) return { error: writeError };
      if (called) {
        const { error: callError } = await supabase.from("contact_calls").insert({ contact_id: row.id, day: todayISO() });
        if (callError) return { error: callError };
      }
      saved.push({ id: row.id, nombre: fields.name, fase: fields.stage });
    }
  });
  return result ?? { guardados: saved, omitidos: skipped };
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
