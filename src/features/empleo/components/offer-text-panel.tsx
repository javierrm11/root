import { Markdown } from "@/components/ui/markdown";
import { Row, RowList, Section } from "@/components/ui/primitives";
import { JOB_SOURCES } from "@/lib/constants";
import { formatShortDay } from "@/lib/dates";
import type { JobOffer } from "@/lib/types";

/** Pestaña «Oferta»: el texto tal como lo guardó Claude (Markdown), el contacto y de dónde salió. */
export function OfferTextPanel({ offer }: { offer: Pick<JobOffer, "description" | "contact" | "source" | "posted_on"> }) {
  const details = [
    ["Fuente", JOB_SOURCES[offer.source].label],
    ["Contacto", offer.contact],
    ["Publicada", offer.posted_on ? formatShortDay(offer.posted_on) : null],
  ].filter((d): d is [string, string] => Boolean(d[1]));

  return (
    <div className="flex flex-col gap-3.5">
      <Section title="Texto de la oferta">
        {offer.description ? (
          <Markdown math={false}>{offer.description}</Markdown>
        ) : (
          <p className="text-sm text-muted">Esta oferta no tiene texto guardado. Sin él, Claude no puede valorar bien el encaje: pídele que lo busque en el enlace o pégalo a mano.</p>
        )}
      </Section>
      <Section title="Datos">
        <RowList>
          {details.map(([label, value]) => (
            <Row key={label} leading={<span className="w-20 shrink-0 text-[13px] text-muted">{label}</span>} title={<span className="[overflow-wrap:anywhere]">{value}</span>} />
          ))}
        </RowList>
      </Section>
    </div>
  );
}
