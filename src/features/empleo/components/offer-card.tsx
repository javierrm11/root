import { Chip, Row } from "@/components/ui/primitives";
import { JOB_SOURCES, JOB_STATUS } from "@/lib/constants";
import type { getOffersScreen } from "../offers";
import { MatchScore } from "./match-score";

type Offer = Awaited<ReturnType<typeof getOffersScreen>>["offers"][number];

/**
 * Una oferta de la lista: título, empresa y ubicación, chips (fuente, estado si no es «Nueva», «Te falta algo clave»,
 * «Correo listo»), cuánto hace de la oferta («Hoy», «Ayer», «Hace N días») y, a la derecha, el encaje con su tono, o
 * «Sin valorar». Toda la fila lleva a la ficha.
 */
export function OfferRow({ offer }: { offer: Offer }) {
  const source = JOB_SOURCES[offer.source];
  const status = JOB_STATUS[offer.status];

  return (
    <Row
      href={`/empleo/oferta/${offer.id}`}
      title={offer.title}
      subtitle={
        <>
          <span className="block">{[offer.company, offer.location].filter(Boolean).join(" · ")}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-muted">{offer.ageLabel}</span>
            <Chip tone={source.tone}>{source.label}</Chip>
            {offer.status !== "nueva" && <Chip tone={status.tone}>{status.label}</Chip>}
            {offer.blockers > 0 && <Chip tone="content">Te falta algo clave</Chip>}
            {offer.hasEmail && <Chip tone="study">Correo listo</Chip>}
          </span>
        </>
      }
      trailing={
        offer.score === null ? (
          <span className="text-[13px] font-semibold text-muted">Sin valorar</span>
        ) : (
          <span className="flex flex-col items-end gap-1">
            <MatchScore score={offer.score} />
            {offer.stale && <span className="text-[11px] font-bold text-muted">CV anterior</span>}
          </span>
        )
      }
    />
  );
}
