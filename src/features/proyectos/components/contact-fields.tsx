"use client";

import { useState } from "react";
import { Field, FieldRow, Input, Select, Textarea } from "@/components/ui/field";
import { CONTACT_KINDS, toOptions, type ContactKind } from "@/lib/constants";
import type { Contact } from "@/lib/types";
import { CONTACT_STAGES } from "../contacts";

/** Campos de un contacto. Cliente porque las fases dependen de si es para vender o para trabajo. */
export function ContactFields({ contact, kind: initial = "venta" }: { contact?: Contact; kind?: ContactKind }) {
  const [kind, setKind] = useState<ContactKind>(contact?.kind ?? initial);

  return (
    <>
      <Field label="Negocio o empresa">
        <Input name="name" required defaultValue={contact?.name} placeholder="Barbería Sol" />
      </Field>
      <FieldRow>
        <Field label="Para qué">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ContactKind)} options={toOptions(CONTACT_KINDS)} />
        </Field>
        <Field label="Fase">
          <Select key={kind} name="stage" defaultValue={contact?.stage ?? "por_llamar"} options={CONTACT_STAGES[kind].map((s) => ({ value: s.key, label: s.label }))} />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Teléfono">
          <Input name="phone" type="tel" defaultValue={contact?.phone ?? ""} />
        </Field>
        <Field label="Próxima llamada">
          <Input name="next_call" type="date" defaultValue={contact?.next_call ?? ""} />
        </Field>
      </FieldRow>
      <Field label="Web o red social">
        <Input name="web" type="url" defaultValue={contact?.web ?? ""} placeholder="https://" />
      </Field>
      <Field label="Notas" hint="Con quién hablaste, qué te dijeron, respuestas del formulario…">
        <Textarea name="notes" defaultValue={contact?.notes ?? ""} className="min-h-28" />
      </Field>
    </>
  );
}
