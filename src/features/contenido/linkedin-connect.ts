import "server-only";
import { requireUser } from "@/lib/supabase/server";
import { exchangeCode, LinkedinConnectError, linkedinKeys } from "./linkedin-api";
import { encryptToken } from "./linkedin-token";

// La vuelta de LinkedIn al conectar (spec 023). El `state` de la cookie, atado a la sesión, impide que alguien
// enganche su permiso (o el tuyo) a otra cuenta con un enlace preparado.

export const STATE_COOKIE = "li_state";
export const CALLBACK_PATH = "/api/linkedin/callback";

/** Lo que Ajustes dice al volver (`?linkedin=`). */
export type ConnectResult = "conectado" | "denegado" | "sin-configurar" | "caducado" | "claves" | "permiso" | "perfil" | "guardar" | "error";

/** Dirección pública de la app según la petición; LinkedIn exige que la de vuelta sea exactamente la registrada. */
export function publicOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocol}://${host}`;
}

export const stateCookie = (state: string, userId: string) => `${state}.${userId}`;

export async function completeConnection(input: {
  code: string | null;
  error: string | null;
  state: string | null;
  cookie: string | undefined;
  redirectUri: string;
}): Promise<ConnectResult> {
  const keys = linkedinKeys();
  if (!keys) return "sin-configurar";
  const { supabase, userId } = await requireUser();
  if (!input.state || input.cookie !== stateCookie(input.state, userId)) return "caducado";
  if (input.error) return "denegado";
  if (!input.code) return "error";

  try {
    const { token, expiresInSeconds, memberUrn, name } = await exchangeCode(input.code, input.redirectUri, keys);
    const { error } = await supabase.from("linkedin_accounts").upsert(
      {
        user_id: userId,
        name: name.slice(0, 200),
        member_urn: memberUrn,
        token: encryptToken(token, keys.secret, userId),
        expires_at: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (!error) return "conectado";
    console.error("LinkedIn: no se guardó la conexión", error.code, error.message);
    return "guardar";
  } catch (error) {
    console.error("LinkedIn: no se pudo conectar", error instanceof Error ? error.message : error);
    return error instanceof LinkedinConnectError ? error.step : "error";
  }
}
