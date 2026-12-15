import { CopyButton } from "@/components/ui/copy-button";
import { Markdown } from "@/components/ui/markdown";
import { Section } from "@/components/ui/primitives";
import { formatShortDay, todayISO } from "@/lib/dates";
import type { JobOffer } from "@/lib/types";
import type { AskContext } from "@/features/estudios/ask";
import { AskClaude } from "@/features/estudios/components/ask-claude";

type Props = {
  offer: Pick<JobOffer, "id" | "title" | "company" | "cv_text" | "cv_letter" | "cv_at">;
  cvUploaded: boolean;
};

/**
 * Pestaña «Mi CV»: pedir el CV adaptado a esta oferta, leer su texto (Markdown) y la carta, y copiarlos. Hay uno solo por oferta.
 * La app no guarda ningún PDF: lo crea Claude en el chat.
 */
export function CvPanel({ offer, cvUploaded }: Props) {
  const context: AskContext = { offerId: offer.id, offerTitle: offer.title, offerCompany: offer.company };
  const savedOn = offer.cv_at ? formatShortDay(todayISO(new Date(offer.cv_at))) : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Section title="CV adaptado" aside={savedOn && <span className="text-xs font-bold text-muted">Guardado el {savedOn}</span>}>
        {offer.cv_text ? (
          <>
            <article className="rounded-2xl bg-surface-2 px-3.5 pt-3.5 pb-1">
              <Markdown math={false}>{offer.cv_text}</Markdown>
            </article>
            <div className="mt-3">
              <CopyButton value={offer.cv_text} label="Copiar texto" variant="primary" />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">
            Aún no hay un CV adaptado a esta oferta. Claude lo prepara con tu CV, resaltando lo que más pesa en ella, y guarda aquí el texto.
            {!cvUploaded && " Primero sube tu CV en Empleo, pestaña Currículum."}
          </p>
        )}
        <div className="mt-3">
          <AskClaude kind="job_adapt" context={context} label="Adaptar mi CV a esta oferta" variant="ghost" />
        </div>
        <p className="mt-3 text-xs leading-snug text-muted">El PDF te lo crea Claude en el chat: descárgalo de la conversación.</p>
        <p className="mt-1.5 text-xs leading-snug text-muted">Pedirlo otra vez sustituye el texto anterior.</p>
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
