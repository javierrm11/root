import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Section } from "@/components/ui/primitives";
import { formatShortDay, todayISO } from "@/lib/dates";
import type { JobOffer } from "@/lib/types";
import type { AskContext } from "@/features/estudios/ask";
import { AskClaude } from "@/features/estudios/components/ask-claude";

type Props = {
  offer: Pick<JobOffer, "id" | "title" | "company" | "cv_letter" | "cv_at">;
  /** URL firmada del PDF del CV adaptado (null si aún no hay). */
  cvUrl: string | null;
  cvUploaded: boolean;
};

/** Pestaña «Mi CV»: pedir el CV adaptado a esta oferta, abrir su PDF y copiar la carta. Hay uno solo por oferta. */
export function CvPanel({ offer, cvUrl, cvUploaded }: Props) {
  const context: AskContext = { offerId: offer.id, offerTitle: offer.title, offerCompany: offer.company };
  const savedOn = offer.cv_at ? formatShortDay(todayISO(new Date(offer.cv_at))) : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Section title="CV adaptado">
        {cvUrl ? (
          <a href={cvUrl} target="_blank" rel="noreferrer" className={buttonClass({ wide: true })}>
            Abrir PDF{savedOn && ` · ${savedOn}`}
          </a>
        ) : (
          <p className="text-sm text-muted">
            Aún no hay un CV adaptado a esta oferta. Claude lo prepara con tu CV, resaltando lo que más pesa en ella, y lo guarda aquí en PDF.
            {!cvUploaded && " Primero sube tu CV en Empleo, pestaña Currículum."}
          </p>
        )}
        <div className="mt-3">
          <AskClaude kind="job_adapt" context={context} label="Adaptar mi CV a esta oferta" variant="ghost" />
        </div>
        <p className="mt-3 text-xs leading-snug text-muted">
          Es una plantilla sencilla con el mismo contenido de tu CV, reordenado para esta oferta; no el diseño de tu CV original. Pedirlo otra vez sustituye el anterior.
        </p>
      </Section>

      {offer.cv_letter && (
        <Section title="Carta de presentación">
          <p className="rounded-2xl bg-surface-2 p-3.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap">{offer.cv_letter}</p>
          <div className="mt-3">
            <CopyButton value={offer.cv_letter} label="Copiar texto" variant="primary" />
          </div>
        </Section>
      )}
    </div>
  );
}
