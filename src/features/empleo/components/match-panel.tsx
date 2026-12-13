import { Chip, EmptyState, Section } from "@/components/ui/primitives";
import { GAP_SEVERITY, JOB_VERDICTS } from "@/lib/constants";
import type { AskContext } from "@/features/estudios/ask";
import { AskClaude } from "@/features/estudios/components/ask-claude";
import type { JobOffer } from "@/lib/types";
import { MatchScore } from "./match-score";

const ESTIMATE_NOTE = "Estimación de Claude a partir de tu CV y de la oferta. No es la probabilidad real de que te llamen";

type Props = {
  offer: Pick<
    JobOffer,
    "id" | "title" | "company" | "match_score" | "match_verdict" | "match_summary" | "match_fits" | "match_gaps" | "match_mismatch" | "match_advice"
  >;
  /** La valoración es de un CV anterior al actual. */
  stale: boolean;
  cvUploaded: boolean;
};

/** Pestaña «Encaje»: el % con su tono, el veredicto de Claude, lo que cuadra, lo que falta y lo que no cuadra. */
export function MatchPanel({ offer, stale, cvUploaded }: Props) {
  const context: AskContext = { offerId: offer.id, offerTitle: offer.title, offerCompany: offer.company };

  if (offer.match_score === null) {
    return (
      <Section>
        <EmptyState icon="sparkles" title="Sin valorar">
          Claude compara tu CV con la oferta y te dice qué porcentaje encaja, qué te falta y qué no cuadra.
          {!cvUploaded && " Primero sube tu CV en Empleo, pestaña Currículum: sin él no se puede valorar."}
        </EmptyState>
        <AskClaude kind="job_rate" context={context} label="Valorar encaje" variant="primary" />
      </Section>
    );
  }

  const verdict = offer.match_verdict ? JOB_VERDICTS[offer.match_verdict] : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Section>
        <div className="flex flex-wrap items-center gap-3">
          <MatchScore score={offer.match_score} large />
          {verdict && <Chip tone={verdict.tone}>{verdict.label}</Chip>}
        </div>
        {offer.match_summary && <p className="mt-3 text-[15px] leading-relaxed">{offer.match_summary}</p>}
        <p className="mt-3 text-xs leading-snug text-muted">{ESTIMATE_NOTE}</p>

        {stale && (
          <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-[13px] leading-snug font-semibold">
            Valorada con un CV anterior: tu CV ha cambiado desde entonces y el encaje puede ser otro.
          </p>
        )}
        <div className="mt-3">
          <AskClaude kind="job_rate" context={context} label="Valorar de nuevo" variant={stale ? "primary" : "ghost"} />
        </div>
      </Section>

      <List title="Cuadra" items={offer.match_fits} />
      {offer.match_gaps.length > 0 && (
        <Section title="Te falta">
          <ul className="flex flex-col gap-2.5">
            {offer.match_gaps.map((gap, i) => {
              const severity = GAP_SEVERITY[gap.gravedad as keyof typeof GAP_SEVERITY];
              return (
                <li key={i} className="flex items-start gap-2.5">
                  <Chip tone={severity?.tone ?? "mut"}>{severity?.label ?? gap.gravedad}</Chip>
                  <span className="min-w-0 pt-0.5 text-[15px] leading-snug">{gap.texto}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      <List title="No cuadra" items={offer.match_mismatch} />

      {offer.match_advice && (
        <Section title="Qué hacer">
          <p className="text-[15px] leading-relaxed">{offer.match_advice}</p>
        </Section>
      )}
    </div>
  );
}

/** Una lista de frases en su tarjeta; si no hay ninguna, no sale. */
function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-2 text-[15px] leading-snug">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-muted" />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
