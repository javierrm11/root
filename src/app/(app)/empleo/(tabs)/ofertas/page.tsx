import { Suspense } from "react";
import { FormSheet } from "@/components/ui/form-sheet";
import { Columns, EmptyState, LinkPills, Section, Skeleton } from "@/components/ui/primitives";
import { screenCache } from "@/lib/cache";
import { JOB_SOURCES, JOB_STATUS, keysOf } from "@/lib/constants";
import { addOffer } from "@/features/empleo/actions";
import { OfferRow } from "@/features/empleo/components/offer-card";
import { OfferFields } from "@/features/empleo/components/offer-fields";
import { getOffersScreen } from "@/features/empleo/offers";
import { AskClaude } from "@/features/estudios/components/ask-claude";

export const metadata = { title: "Ofertas" };

type Param = string | string[] | undefined;
type SearchParams = Promise<{ estado?: Param; fuente?: Param; edad?: Param; orden?: Param }>;

/** Un valor repetido (?estado=a&estado=b) no es un filtro: se ignora. */
const single = (value: Param) => (typeof value === "string" ? value : undefined);

export default function OffersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Offers searchParams={searchParams} />
    </Suspense>
  );
}

async function Offers({ searchParams }: { searchParams: SearchParams }) {
  const { estado, fuente, edad, orden } = await searchParams;
  return <OffersView estado={single(estado)} fuente={single(fuente)} edad={single(edad)} orden={single(orden)} />;
}

async function OffersView({ estado, fuente, edad, orden }: { estado?: string; fuente?: string; edad?: string; orden?: string }) {
  "use cache: private";
  screenCache();
  const screen = await getOffersScreen(estado, fuente, edad, orden);

  /** Enlace de un filtro conservando los demás; «todas», «7» y «encaje» (los valores por defecto) se quitan. */
  const href = (next: { estado?: string; fuente?: string; edad?: string; orden?: string }) => {
    const params = new URLSearchParams();
    const e = "estado" in next ? next.estado : screen.estado;
    const f = "fuente" in next ? next.fuente : screen.fuente;
    const a = "edad" in next ? next.edad : screen.edad;
    const o = "orden" in next ? next.orden : screen.orden;
    if (e && e !== "todas") params.set("estado", e);
    if (f && f !== "todas") params.set("fuente", f);
    if (a && a !== "7") params.set("edad", a);
    if (o && o !== "encaje") params.set("orden", o);
    const query = params.toString();
    return query ? `/empleo/ofertas?${query}` : "/empleo/ofertas";
  };
  const unfiltered = screen.estado === "todas" && screen.fuente === "todas" && screen.edad === "7";

  return (
    <Columns>
      <div>
        <Section title="Buscar ofertas">
          <div className="flex flex-col gap-2">
            <AskClaude kind="job_search" context={{}} label="Buscar en portales" variant="ghost" />
            <AskClaude kind="job_mail" context={{}} label="Buscar en el correo" variant="ghost" />
            <AskClaude kind="job_call" context={{}} label="Guion de llamada" variant="ghost" />
          </div>
          <p className="mt-3 text-xs leading-snug text-muted">
            Claude busca con la web pública y puede que no vea todo: LinkedIn e InfoJobs bloquean a veces a los robots. Las alertas de tu correo suelen ser la vía más fiable.
          </p>
          {!screen.cvUploaded && (
            <p className="mt-2 text-[13px] leading-snug font-semibold">
              Sube tu CV en la pestaña Currículum para que Claude pueda valorar el encaje y adaptarlo.
            </p>
          )}
        </Section>
        <div className="mt-3.5">
          <FormSheet
            title="Añadir una oferta"
            trigger={{ label: "Añadir una oferta", icon: "plus", variant: "outline", wide: true }}
            action={addOffer}
          >
            <OfferFields />
          </FormSheet>
        </div>
      </div>

      <div>
        <LinkPills
          label="Filtrar por estado"
          items={[
            { href: href({ estado: "todas" }), label: "Todas", active: screen.estado === "todas", count: screen.counts.estado.todas },
            ...keysOf(JOB_STATUS).map((status) => ({
              href: href({ estado: status }),
              label: `${JOB_STATUS[status].label}s`,
              active: screen.estado === status,
              count: screen.counts.estado[status],
            })),
          ]}
        />
        <LinkPills
          label="Filtrar por fuente"
          items={[
            { href: href({ fuente: "todas" }), label: "Todas", active: screen.fuente === "todas", count: screen.counts.fuente.todas },
            ...keysOf(JOB_SOURCES).map((source) => ({
              href: href({ fuente: source }),
              label: JOB_SOURCES[source].label,
              active: screen.fuente === source,
              count: screen.counts.fuente[source],
            })),
          ]}
        />
        <LinkPills
          label="Filtrar por antigüedad"
          items={[
            { href: href({ edad: "7" }), label: "7 días", active: screen.edad === "7", count: screen.counts.edad["7"] },
            { href: href({ edad: "3" }), label: "3 días", active: screen.edad === "3", count: screen.counts.edad["3"] },
            { href: href({ edad: "hoy" }), label: "Hoy", active: screen.edad === "hoy", count: screen.counts.edad.hoy },
          ]}
        />
        <LinkPills
          label="Ordenar"
          items={[
            { href: href({ orden: "encaje" }), label: "Mejor encaje", active: screen.orden === "encaje" },
            { href: href({ orden: "nuevas" }), label: "Más nuevas", active: screen.orden === "nuevas" },
          ]}
        />

        {screen.offers.length ? (
          <div className="flex flex-col gap-2.5">
            {screen.offers.map((offer) => (
              <div key={offer.id} className="rounded-[20px] bg-surface px-4 py-1.5 shadow-[var(--shadow)]">
                <OfferRow offer={offer} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon="work" title="Sin ofertas">
            {unfiltered
              ? "Aún no hay ofertas. Pídele a Claude que busque en los portales o en tu correo, o añade una a mano."
              : "No hay ninguna oferta con estos filtros. Quita alguno para ver el resto."}
          </EmptyState>
        )}
      </div>
    </Columns>
  );
}
