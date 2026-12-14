import { Markdown } from "@/components/ui/markdown";
import { Section } from "@/components/ui/primitives";
import { formatShortDay, todayISO } from "@/lib/dates";
import type { JobOffer } from "@/lib/types";
import type { AskContext } from "@/features/estudios/ask";
import { AskClaude } from "@/features/estudios/components/ask-claude";

/** Pestaña «Llamada»: el guion de la llamada (Markdown) y el botón para pedirlo, o pedirlo de nuevo. */
export function CallPanel({ offer }: { offer: Pick<JobOffer, "id" | "title" | "company" | "call_script" | "call_script_at"> }) {
  const context: AskContext = { offerId: offer.id, offerTitle: offer.title, offerCompany: offer.company };
  const savedOn = offer.call_script_at ? formatShortDay(todayISO(new Date(offer.call_script_at))) : null;

  return (
    <Section title="Guion de la llamada">
      {offer.call_script ? (
        <article className="rounded-2xl bg-surface-2 px-3.5 pt-3.5 pb-1">
          <Markdown math={false}>{offer.call_script}</Markdown>
        </article>
      ) : (
        <p className="text-sm text-muted">
          Claude te escribe un guion corto para llamar: cómo presentarte en 15 segundos, qué preguntar, qué responder a las objeciones típicas, cómo cerrar y qué
          apuntar.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <AskClaude kind="job_call" context={context} label="Pedir guion de llamada" variant="ghost" />
        {savedOn && <span className="text-xs font-bold text-muted">Guardado el {savedOn}</span>}
      </div>
    </Section>
  );
}
