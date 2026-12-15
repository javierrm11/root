import { Suspense } from "react";
import { Columns, EmptyState, LinkPills, RowList, Section, Skeleton, Stat } from "@/components/ui/primitives";
import { screenCache } from "@/lib/cache";
import { agoDays } from "@/lib/format";
import { AskClaude } from "@/features/estudios/components/ask-claude";
import { COMPANY_HOME, COMPANY_MAX_KM } from "@/features/empleo/companies-input";
import { DATA_STALE_DAYS } from "@/features/empleo/companies-logic";
import { getCompaniesScreen } from "@/features/empleo/companies";
import { CompaniesSearch } from "@/features/empleo/components/companies-search";
import { CompanyCard } from "@/features/empleo/components/company-card";

export const metadata = { title: "Empresas" };

// «Buscar empresas» encadena hasta 18 llamadas a Google, con esperas: puede tardar más que una pantalla normal.
export const maxDuration = 300;

type Param = string | string[] | undefined;
type SearchParams = Promise<{ ver?: Param }>;

/** Un valor repetido (?ver=a&ver=b) no es un filtro: se ignora. */
const single = (value: Param) => (typeof value === "string" ? value : undefined);

export default function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Companies searchParams={searchParams} />
    </Suspense>
  );
}

async function Companies({ searchParams }: { searchParams: SearchParams }) {
  const { ver } = await searchParams;
  return <CompaniesView ver={single(ver)} />;
}

const TITLES = { siguientes: "Las más cercanas por enviar", enviadas: "Enviadas", descartadas: "Descartadas" } as const;

async function CompaniesView({ ver }: { ver?: string }) {
  "use cache: private";
  screenCache();
  const screen = await getCompaniesScreen(ver);
  const { counts, total } = screen;

  const top = (
    <Section title="Empresas cercanas">
      {total > 0 ? (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <Stat value={total} label="Guardadas" />
            <Stat value={counts.siguientes} label="Sin enviar" accent />
            <Stat value={counts.enviadas} label="Enviadas" />
          </div>
          {screen.dataAgeDays !== null && <p className="mt-3 text-xs text-muted">Datos de Google de {agoDays(screen.dataAgeDays)}</p>}
          {screen.stale && (
            <p className="mt-2 text-[13px] leading-snug font-semibold">
              Los datos de Google (web, teléfono y ubicación) tienen {DATA_STALE_DAYS} días o más. Pulsa «Buscar empresas» para refrescarlos.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">
          Busca las empresas de tecnología y digitales que hay a menos de {COMPANY_MAX_KM} km de {COMPANY_HOME.name}. Verás las 10 más cercanas, Claude te
          prepara el correo de cada una y tú lo envías a mano: al marcarla como enviada, entra la siguiente.
        </p>
      )}
      <CompaniesSearch total={total} />
      {!screen.cvUploaded && (
        <p className="mt-3 text-[13px] leading-snug font-semibold">Sube tu CV en la pestaña Currículum para que Claude pueda adaptar cada correo.</p>
      )}
    </Section>
  );

  if (total === 0) return top;

  /** Enlace de una pastilla: «siguientes» (el valor por defecto) no lleva parámetro. */
  const href = (view: string) => (view === "siguientes" ? "/empleo/empresas" : `/empleo/empresas?ver=${view}`);

  return (
    <Columns>
      <div>{top}</div>

      <div>
        <LinkPills
          label="Ver empresas"
          items={(["siguientes", "enviadas", "descartadas"] as const).map((view) => ({
            href: href(view),
            label: view === "siguientes" ? "Siguientes" : view === "enviadas" ? "Enviadas" : "Descartadas",
            active: screen.ver === view,
            count: counts[view],
          }))}
        />

        {screen.companies.length ? (
          <Section title={TITLES[screen.ver]}>
            {screen.ver === "siguientes" && (
              <div className="mb-3">
                <AskClaude kind="company_emails" context={{}} label="Pedir correos a Claude" variant="ghost" />
              </div>
            )}
            <RowList>
              {screen.companies.map((company) => (
                <CompanyCard key={company.id} company={company} view={screen.ver} />
              ))}
            </RowList>
            {screen.ver === "siguientes" && screen.remaining > 0 && (
              <p className="mt-3 text-[13px] font-semibold text-muted">
                {screen.remaining === 1 ? "Queda 1 más" : `Quedan ${screen.remaining} más`}. Entran al marcar o descartar alguna de estas.
              </p>
            )}
          </Section>
        ) : (
          <EmptyState
            icon="work"
            title={screen.ver === "siguientes" ? "Nada pendiente" : screen.ver === "enviadas" ? "Ninguna enviada" : "Ninguna descartada"}
          >
            {screen.ver === "siguientes"
              ? "Ya has marcado o descartado todas las empresas guardadas. Pulsa «Buscar empresas» para traer más."
              : "Aquí saldrán las empresas que marques. Con «Volver a pendiente» las devuelves a Siguientes."}
          </EmptyState>
        )}
      </div>
    </Columns>
  );
}
