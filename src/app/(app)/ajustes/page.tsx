import { Suspense } from "react";
import { screenCache } from "@/lib/cache";
import { headers } from "next/headers";
import { PageHeader } from "@/components/layout/page-header";
import { ThemePicker } from "@/components/layout/theme-picker";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { Chip, Row, RowList, Section, Skeleton } from "@/components/ui/primitives";
import { aiConfigured } from "@/lib/ai";
import { AI_FEATURES, NOTIFICATIONS, keysOf } from "@/lib/constants";
import { PUSH_PUBLIC_KEY } from "@/lib/push";
import { signOut } from "@/app/login/actions";
import { createMcpSecret, setSetting } from "@/features/ajustes/actions";
import { CopyButton } from "@/components/ui/copy-button";
import { PushSetup, Toggle } from "@/features/ajustes/components";
import { getMcpSecret, getSettings } from "@/features/ajustes/queries";
import { isOwnerEmail } from "@/lib/supabase/owner";
import { requireUser } from "@/lib/supabase/server";
import { MCP_TOOLS } from "@/features/mcp/tools";

export const metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" back={{ href: "/", label: "Hoy" }} />
      <ThemePicker />
      <Suspense fallback={<Skeleton lines={6} />}>
        <Preferences />
      </Suspense>
      <Section title="Sesión">
        <form action={signOut}>
          <Button type="submit" variant="ghost" icon="logout" wide>
            Cerrar sesión
          </Button>
        </form>
      </Section>
    </>
  );
}

async function Preferences() {
  "use cache: private";
  screenCache();
  const [settings, { email }, ownSecret] = await Promise.all([getSettings(), requireUser(), getMcpSecret()]);
  // Cada usuario ve solo SU conector: el dueño el de MCP_SECRET y los demás el que generan aquí.
  const owner = isOwnerEmail(email);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const secret = owner ? process.env.MCP_SECRET : ownSecret;
  const mcpUrl = secret ? `${origin}/api/mcp/${secret}` : null;
  const canCreate = !owner && Boolean(process.env.SUPABASE_SECRET_KEY);
  const mcpReady = Boolean(mcpUrl && (owner ? process.env.ROOT_EMAIL && process.env.ROOT_PASSWORD : process.env.SUPABASE_SECRET_KEY));

  return (
    <>
      <Section title="IA · Gemini" aside={<Chip tone={aiConfigured() ? "gym" : "mut"}>{aiConfigured() ? "Conectado" : "Sin clave"}</Chip>}>
        <p className="mb-1 text-[13px] text-muted">Dentro de la app: resume temas, crea flashcards desde tus PDF y prepara la revisión del domingo.</p>
        <RowList>
          {keysOf(AI_FEATURES).map((key) => (
            <ActionButton key={key} action={setSetting.bind(null, "ai", key, !settings.ai[key])} pressed={settings.ai[key]} className="block w-full text-left">
              <Row title={AI_FEATURES[key].label} subtitle={AI_FEATURES[key].short} trailing={<Toggle on={settings.ai[key]} />} />
            </ActionButton>
          ))}
        </RowList>
      </Section>

      <Section title="Claude · conector MCP" aside={<Chip tone={mcpReady ? "gym" : "mut"}>{mcpReady ? "Listo" : "Sin configurar"}</Chip>}>
        <p className="mb-3 text-[13px] text-muted">
          Claude (tu suscripción de claude.ai) lee y escribe tus datos desde el chat o la app del iPhone: planes de estudio, ventanas para publicar, horas, ideas…
        </p>
        {mcpUrl ? (
          <>
            <code className="block rounded-lg bg-surface-2 px-3 py-2.5 font-mono text-xs break-all">{mcpUrl}</code>
            <div className="mt-2 flex flex-wrap gap-2">
              <CopyButton value={mcpUrl} label="Copiar URL" />
              {canCreate && (
                <ActionButton
                  action={createMcpSecret}
                  confirm="¿Cambiar la URL? La de ahora dejará de funcionar y tendrás que volver a añadir el conector en Claude."
                  className="h-9 rounded-2xl px-3.5 text-sm font-bold text-muted"
                >
                  Cambiar URL
                </ActionButton>
              )}
            </div>
            <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-[13px] text-muted">
              <li>Despliega la app (claude.ai no llega a localhost).</li>
              <li>En claude.ai: Ajustes → Conectores → Añadir conector personalizado.</li>
              <li>Pega la URL. Es secreta: quien la tenga accede a tus datos.</li>
            </ol>
          </>
        ) : canCreate ? (
          <ActionButton action={createMcpSecret} className="h-11 rounded-2xl bg-accent px-4 text-[15px] font-bold text-ink">
            Crear mi conector
          </ActionButton>
        ) : (
          <p className="text-[13px] text-muted">
            {owner
              ? "Rellena MCP_SECRET, ROOT_EMAIL y ROOT_PASSWORD en .env para activarlo."
              : "Falta SUPABASE_SECRET_KEY en el servidor para crear tu conector."}
          </p>
        )}
        <h3 className="section-title mt-5 mb-1">Herramientas que ve Claude</h3>
        <RowList>
          {MCP_TOOLS.map((tool) => (
            <Row key={tool.name} title={<span className="font-mono text-[13px]">{tool.name}</span>} subtitle={tool.description} />
          ))}
        </RowList>
      </Section>

      <Section title="Notificaciones" aside={<span className="text-[13px] text-muted">A las 8:00 y a las 20:00</span>}>
        <PushSetup publicKey={PUSH_PUBLIC_KEY} />
        <RowList className="mt-2">
          {keysOf(NOTIFICATIONS).map((key) => (
            <ActionButton
              key={key}
              action={setSetting.bind(null, "notifications", key, !settings.notifications[key])}
              pressed={settings.notifications[key]}
              className="block w-full text-left"
            >
              <Row title={NOTIFICATIONS[key].label} subtitle={NOTIFICATIONS[key].short} trailing={<Toggle on={settings.notifications[key]} />} />
            </ActionButton>
          ))}
        </RowList>
      </Section>
    </>
  );
}
