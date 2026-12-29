import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { Chip, Section } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { formatDay, todayISO } from "@/lib/dates";
import { screenCache } from "@/lib/cache";
import { disconnectLinkedin } from "../linkedin-actions";
import { linkedinKeys } from "../linkedin-api";
import { getLinkedinAccount } from "../linkedin-publish";

const RESULTS: Record<string, string> = {
  conectado: "LinkedIn conectado.",
  denegado: "No has dado el permiso en LinkedIn.",
  error: "No se pudo conectar. Inténtalo otra vez.",
  "sin-configurar": "Faltan las claves de LinkedIn en el servidor.",
};

/** Lo que pasó al volver de LinkedIn (`?linkedin=`). */
export async function LinkedinResult({ searchParams }: { searchParams: Promise<{ linkedin?: string | string[] }> }) {
  const { linkedin } = await searchParams;
  const message = typeof linkedin === "string" && Object.hasOwn(RESULTS, linkedin) ? RESULTS[linkedin] : null;
  if (!message) return null;
  return (
    <p role="status" className="text-sm font-semibold">
      {message}
    </p>
  );
}

/** Ajustes › LinkedIn (spec 023): conectar la cuenta en la que root publica los posts programados. */
export async function LinkedinSettings() {
  "use cache: private";
  screenCache();
  const account = await getLinkedinAccount();
  const configured = Boolean(linkedinKeys());

  const chip = !configured ? "Sin configurar" : !account ? "Sin conectar" : account.expired ? "Caducado" : "Conectado";

  return (
    <Section title="LinkedIn" aside={<Chip tone={chip === "Conectado" ? "gym" : "mut"}>{chip}</Chip>}>
      <p className="mb-3 text-[13px] text-muted">
        {account && !account.expired
          ? `Conectado como ${account.name || "tu perfil"} · caduca el ${formatDay(todayISO(new Date(account.expiresAt)))}. Los posts que programes salen solos.`
          : "Para publicar solos los posts que programes en Contenido › LinkedIn."}
      </p>
      {configured && (
        <div className="flex flex-wrap items-center gap-2">
          {/* <a> y no <Link>: es una ruta que redirige a LinkedIn y no se puede precargar. */}
          <a href="/api/linkedin/conectar" className={cn(buttonClass({ variant: account && !account.expired ? "outline" : "primary" }))}>
            {account ? "Volver a conectar" : "Conectar LinkedIn"}
          </a>
          {account && (
            <ActionButton
              action={disconnectLinkedin}
              confirm="¿Desconectar LinkedIn? Lo que tengas programado dejará de estarlo."
              className="flex min-h-11 items-center px-2 text-[13px] font-semibold text-muted"
            >
              Desconectar
            </ActionButton>
          )}
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">En el iPhone, conéctalo desde Safari o desde el ordenador. El permiso dura 60 días.</p>
    </Section>
  );
}
