import { ChoicePills, Field, Input, Textarea } from "@/components/ui/field";
import { JOB_SOURCES, toOptions } from "@/lib/constants";

/** Campos de «Añadir una oferta» (a mano): las que te llegan por otro lado y quieres valorar o adaptar. */
export function OfferFields() {
  return (
    <>
      <Field label="Título">
        <Input name="title" required maxLength={160} placeholder="Desarrollador web" />
      </Field>
      <Field label="Empresa">
        <Input name="company" required maxLength={120} />
      </Field>
      <ChoicePills label="Fuente" name="source" options={toOptions(JOB_SOURCES)} defaultValue="otro" />
      <Field label="Enlace (opcional)">
        <Input name="url" type="url" inputMode="url" maxLength={2000} placeholder="https://…" />
      </Field>
      <Field label="Texto de la oferta (opcional)" hint="Pégalo entero: sin él, Claude no puede valorar bien el encaje.">
        <Textarea name="description" maxLength={8000} />
      </Field>
      <Field label="Ubicación (opcional)">
        <Input name="location" maxLength={160} placeholder="Madrid · híbrido" />
      </Field>
      <Field label="Salario (opcional)">
        <Input name="salary" maxLength={120} />
      </Field>
      <Field label="Contacto (opcional)">
        <Input name="contact" maxLength={200} placeholder="Nombre y cómo localizarle" />
      </Field>
    </>
  );
}
