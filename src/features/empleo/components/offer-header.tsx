import { ActionButton } from "@/components/ui/action-button";
import { Chip, Section } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { JOB_SOURCES, JOB_STATUS, keysOf } from "@/lib/constants";
import type { JobOffer } from "@/lib/types";
import { setOfferStatus } from "../actions";
import { isHttpUrl } from "../logic";

/**
 * Cabecera de la ficha: título, empresa, ubicación y salario, la fuente y su antigüedad, el enlace a la oferta (solo http o https, en
 * pestaña nueva y sin dar acceso a esta) y el estado, que cambia el usuario con un toque (Claude no lo toca).
 */
export function OfferHeader({
  offer,
  ageLabel,
}: {
  offer: Pick<JobOffer, "id" | "title" | "company" | "source" | "status" | "url" | "location" | "salary">;
  /** Cuánto hace de la oferta («Hoy», «Ayer», «Hace N días»), según su fecha efectiva. */
  ageLabel: string;
}) {
  const source = JOB_SOURCES[offer.source];
  const facts = [offer.location, offer.salary].filter(Boolean);

  return (
    <Section>
      <h1 className="text-2xl leading-tight font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{offer.title}</h1>
      <p className="mt-1 text-[15px] font-semibold">{offer.company}</p>
      {facts.length > 0 && (
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted">
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip tone={source.tone}>{source.label}</Chip>
        <span className="text-xs font-bold text-muted">{ageLabel}</span>
        {isHttpUrl(offer.url) && (
          <a href={offer.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-[13px] font-bold text-acc">
            Abrir oferta
          </a>
        )}
      </div>

      <div role="group" aria-label="Estado" className="mt-2 flex gap-1 rounded-[18px] bg-surface-2 p-1">
        {keysOf(JOB_STATUS).map((status) => {
          const on = offer.status === status;
          return (
            <ActionButton
              key={status}
              action={setOfferStatus.bind(null, offer.id, status)}
              pressed={on}
              className={cn("min-h-11 flex-1 rounded-[14px] px-3 text-sm font-extrabold", on ? `tinted tone-${JOB_STATUS[status].tone}` : "text-muted")}
            >
              {JOB_STATUS[status].label}
            </ActionButton>
          );
        })}
      </div>
    </Section>
  );
}
