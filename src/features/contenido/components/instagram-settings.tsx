import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { Chip, Section } from "@/components/ui/primitives";
import { screenCache } from "@/lib/cache";
import { disconnectInstagram } from "../instagram-actions";
import { instagramKeys } from "../instagram-api";
import type { InstagramConnectResult } from "../instagram-connect";
import { getInstagramAccount } from "../instagram-publish";

const RESULTS: Record<InstagramConnectResult, string> = {
  conectado: "Instagram conectado.",
  denegado: "No has dado el permiso en Instagram.",
  "sin-configurar": "Faltan las claves de Instagram en el servidor.",
  caducado: "La conexión caducó o volvió a otro navegador. Pulsa «Conectar Instagram» otra vez.",
  permiso: "Instagram no ha dado el permiso. Revisa INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET e INSTAGRAM_CONFIG_ID, y la dirección de vuelta en la app de Meta.",
  perfil: "No se ha compartido ninguna cuenta. Comprueba que es profesional y márcala al dar el permiso.",
  varias: "Has compartido más de una cuenta. Vuelve a conectar y marca solo en la que quieres publicar.",
  guardar: "Instagram dio el permiso, pero no se pudo guardar en la base de datos.",
  error: "No se pudo conectar con Instagram. Inténtalo otra vez.",
};

/** Lo que pasó al volver de Instagram (`?instagram=`). */
export async function InstagramResult({ searchParams }: { searchParams: Promise<{ instagram?: string | string[] }> }) {
  const { instagram } = await searchParams;
  const message = typeof instagram === "string" && Object.hasOwn(RESULTS, instagram) ? RESULTS[instagram as InstagramConnectResult] : null;
  if (!message) return null;
  return (
    <p role="status" className="text-sm font-semibold">
      {message}
    </p>
  );
}

/** Ajustes › Instagram (spec 026): conectar la cuenta en la que root publica los posts programados. */
export async function InstagramSettings() {
  "use cache: private";
  screenCache();
  const account = await getInstagramAccount();
  const configured = Boolean(instagramKeys());
  const active = account && !account.expired;
  const chip = !configured ? "Sin configurar" : active ? "Conectado" : account ? "Caducado" : "Sin conectar";

  return (
    <Section title="Instagram" aside={<Chip tone={chip === "Conectado" ? "gym" : "mut"}>{chip}</Chip>}>
      <p className="mb-3 text-[13px] text-muted">
        {active
          ? `Conectado como ${account.name ? `@${account.name}` : "tu cuenta"}. Los posts que programes salen solos.`
          : "Para publicar solos los posts que programes en Contenido › Instagram. Tu cuenta tiene que ser profesional."}
      </p>
      {configured && (
        <div className="flex flex-wrap items-center gap-2">
          {/* <a> y no <Link>: es una ruta que redirige a Instagram y no se puede precargar. */}
          <a href="/api/instagram/conectar" className={buttonClass({ variant: active ? "outline" : "primary" })}>
            {account ? "Volver a conectar" : "Conectar Instagram"}
          </a>
          {account && (
            <ActionButton
              action={disconnectInstagram}
              confirm="¿Desconectar Instagram? Lo que tengas programado dejará de estarlo."
              className="flex min-h-11 items-center px-2 text-[13px] font-semibold text-muted"
            >
              Desconectar
            </ActionButton>
          )}
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">En el iPhone, conéctalo desde Safari o desde el ordenador.</p>
    </Section>
  );
}
