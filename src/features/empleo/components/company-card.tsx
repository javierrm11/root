import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { Chip } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { todayISO, formatShortDay } from "@/lib/dates";
import type { getCompaniesScreen } from "../companies";
import { setCompanyStatus } from "../companies-actions";
import type { CompanyView } from "../companies-logic";
import { isHttpUrl } from "../logic";
import { Field } from "./email-panel";

type Company = Awaited<ReturnType<typeof getCompaniesScreen>>["companies"][number];

const kmFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** «a 12,4 km»: la distancia en línea recta, con coma decimal. */
export const distanceLabel = (km: number) => `a ${kmFormat.format(Number(km))} km`;

/** El dominio de una web para enseñarlo como texto del enlace («tecnova.example.com»). */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Solo dígitos y «+» para el enlace `tel:` (lo demás, espacios y guiones, estorba). */
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

const LINK = "flex min-h-11 items-center text-[13px] font-bold text-acc [overflow-wrap:anywhere]";

/**
 * Una empresa cercana: nombre, distancia, dirección, web (solo http o https, en pestaña nueva), teléfono y su correo. En
 * «Siguientes», con el correo que dejó Claude en cajas (cada una con su botón de copiar) o «Aún sin correo», y los botones
 * «Marcar como enviada» y «No me interesa». En «Enviadas» y «Descartadas», «Volver a pendiente». La app no envía nada.
 */
export function CompanyCard({ company, view }: { company: Company; view: CompanyView }) {
  const pending = view === "siguientes";
  const web = isHttpUrl(company.website) ? company.website : null;
  const map = isHttpUrl(company.mapsUrl) ? company.mapsUrl : null;
  const sent = company.sentAt ? formatShortDay(todayISO(new Date(company.sentAt))) : null;

  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{company.name}</p>
          <p className="mt-0.5 text-[13px] font-semibold text-muted">{distanceLabel(company.distanceKm)}</p>
        </div>
        {pending && (company.hasEmail ? <Chip tone="study">Correo listo</Chip> : <Chip>Aún sin correo</Chip>)}
        {view === "enviadas" && sent && <span className="shrink-0 text-xs font-bold text-muted">Enviada el {sent}</span>}
      </div>

      {(company.address || web || company.phone) && (
        <div className="mt-1 flex flex-col">
          {company.address &&
            (map ? (
              <a href={map} target="_blank" rel="noopener noreferrer" className={cn(LINK, "font-semibold")}>
                {company.address}
              </a>
            ) : (
              <p className="py-1 text-[13px] leading-snug text-muted [overflow-wrap:anywhere]">{company.address}</p>
            ))}
          {(web || company.phone) && (
            <div className="flex flex-wrap gap-x-5">
              {web && (
                <a href={web} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {hostOf(web)}
                </a>
              )}
              {company.phone && (
                <a href={telHref(company.phone)} className={LINK}>
                  {company.phone}
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {pending && company.hasEmail && (
        <div className="mt-3 flex flex-col gap-4">
          {company.emailTo && <Field label="Para" value={company.emailTo} copy="Copiar dirección" />}
          {company.emailSubject && <Field label="Asunto" value={company.emailSubject} copy="Copiar asunto" />}
          {company.emailBody && <Field label="Mensaje" value={company.emailBody} copy="Copiar mensaje" multiline />}
          <p className="text-xs leading-snug text-muted">Adjunta tu CV en PDF: pídele a Claude en el chat que lo cree.</p>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {pending ? (
          <>
            <ActionButton action={setCompanyStatus.bind(null, company.id, "enviada")} className={cn(buttonClass({ variant: "primary" }), "flex-1")}>
              Marcar como enviada
            </ActionButton>
            <ActionButton action={setCompanyStatus.bind(null, company.id, "descartada")} className={cn(buttonClass({ variant: "ghost" }), "flex-1")}>
              No me interesa
            </ActionButton>
          </>
        ) : (
          <ActionButton action={setCompanyStatus.bind(null, company.id, "pendiente")} className={cn(buttonClass({ variant: "ghost" }), "flex-1")}>
            Volver a pendiente
          </ActionButton>
        )}
      </div>
    </div>
  );
}
