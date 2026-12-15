import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/tabs";
import { screenCache } from "@/lib/cache";
import { deleteOfferAndLeave } from "@/features/empleo/actions";
import { CallPanel } from "@/features/empleo/components/call-panel";
import { CvPanel } from "@/features/empleo/components/cv-panel";
import { EmailPanel } from "@/features/empleo/components/email-panel";
import { MatchPanel } from "@/features/empleo/components/match-panel";
import { OfferHeader } from "@/features/empleo/components/offer-header";
import { OfferTextPanel } from "@/features/empleo/components/offer-text-panel";
import { getOffer } from "@/features/empleo/offers";

export const metadata = { title: "Oferta" };

type Params = Promise<{ id: string }>;

export default function OfferPage({ params }: { params: Params }) {
  return (
    <>
      <Link href="/empleo/ofertas" className="-ml-1 mb-2 inline-flex h-11 items-center gap-0.5 text-[15px] font-semibold text-acc">
        <Icon name="chevron-left" size={22} />
        Ofertas
      </Link>
      <Suspense fallback={<Skeleton lines={6} />}>
        <Offer params={params} />
      </Suspense>
    </>
  );
}

async function Offer({ params }: { params: Params }) {
  const { id } = await params;
  return <OfferView id={id} />;
}

async function OfferView({ id }: { id: string }) {
  "use cache: private";
  screenCache();
  const data = await getOffer(id);
  if (!data) notFound();
  const { offer, cvUploaded, stale, ageLabel } = data;

  return (
    <div className="flex flex-col gap-3.5">
      <OfferHeader offer={offer} ageLabel={ageLabel} />
      <Tabs
        label="Secciones de la oferta"
        items={[
          { id: "encaje", label: "Encaje", panel: <MatchPanel offer={offer} stale={stale} cvUploaded={cvUploaded} /> },
          { id: "cv", label: "Mi CV", panel: <CvPanel offer={offer} cvUploaded={cvUploaded} /> },
          { id: "llamada", label: "Llamada", panel: <CallPanel offer={offer} /> },
          { id: "correo", label: "Correo", panel: <EmailPanel offer={offer} /> },
          { id: "oferta", label: "Oferta", panel: <OfferTextPanel offer={offer} /> },
        ]}
      />
      <div className="mt-2 flex justify-center">
        <ActionButton
          action={deleteOfferAndLeave.bind(null, offer.id)}
          confirm={`¿Borrar «${offer.title}»? También se borra su CV adaptado.`}
          className="min-h-11 px-3 text-[13px] font-semibold text-muted"
        >
          Borrar oferta
        </ActionButton>
      </div>
    </div>
  );
}
