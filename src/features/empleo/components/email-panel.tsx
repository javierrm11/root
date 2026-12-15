import { CopyButton } from "@/components/ui/copy-button";
import { Section } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { JobOffer } from "@/lib/types";
import type { AskContext } from "@/features/estudios/ask";
import { AskClaude } from "@/features/estudios/components/ask-claude";

/** Un dato del correo (su nombre, su texto en una caja y el botón para copiarlo). */
export function Field({ label, value, copy, multiline }: { label: string; value: string; copy: string; multiline?: boolean }) {
  return (
    <div>
      <span className="text-xs font-bold text-muted">{label}</span>
      <p className={cn("mt-1 rounded-2xl bg-surface-2 p-3.5 text-[15px] leading-relaxed break-words", multiline && "whitespace-pre-wrap")}>{value}</p>
      <div className="mt-2">
        <CopyButton value={value} label={copy} variant="ghost" />
      </div>
    </div>
  );
}

/**
 * Pestaña «Correo»: el correo para enviar el CV a la empresa (dirección, asunto y mensaje, cada uno con su botón de copiar) o,
 * si aún no hay, qué es y el botón para pedirlo. La app no envía nada: se copia y se pega.
 */
export function EmailPanel({ offer }: { offer: Pick<JobOffer, "id" | "title" | "company" | "email_to" | "email_subject" | "email_body"> }) {
  const context: AskContext = { offerId: offer.id, offerTitle: offer.title, offerCompany: offer.company };
  const hasEmail = Boolean(offer.email_subject || offer.email_body);

  if (!hasEmail) {
    return (
      <Section title="Correo para enviar tu CV">
        <p className="text-sm text-muted">
          Claude te escribe el correo para mandar tu CV a esta empresa: el asunto y el mensaje, y la dirección si la oferta la trae. Tú lo copias y lo envías.
        </p>
        <div className="mt-3">
          <AskClaude kind="job_email" context={context} label="Pedir correo" variant="primary" />
        </div>
      </Section>
    );
  }

  return (
    <Section title="Correo para enviar tu CV">
      <div className="flex flex-col gap-4">
        {offer.email_to && <Field label="Para" value={offer.email_to} copy="Copiar dirección" />}
        {offer.email_subject && <Field label="Asunto" value={offer.email_subject} copy="Copiar asunto" />}
        {offer.email_body && <Field label="Mensaje" value={offer.email_body} copy="Copiar mensaje" multiline />}
      </div>
      <p className="mt-4 text-xs leading-snug text-muted">Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree (pestaña Mi CV).</p>
      <div className="mt-3">
        <AskClaude kind="job_email" context={context} label="Pedir otro correo" variant="ghost" />
      </div>
    </Section>
  );
}
