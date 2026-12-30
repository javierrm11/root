import "server-only";
import { requireUser } from "@/lib/supabase/server";
import { exchangeInstagramCode, InstagramConnectError, instagramKeys } from "./instagram-api";
import { stateCookie } from "./linkedin-connect";
import { encryptToken } from "./linkedin-token";

// La vuelta de Instagram al conectar (spec 026), con la misma protección que la de LinkedIn (spec 023).

export const IG_STATE_COOKIE = "ig_state";
export const IG_CALLBACK_PATH = "/api/instagram/callback";

/** Lo que Ajustes dice al volver (`?instagram=`). */
export type InstagramConnectResult = "conectado" | "denegado" | "sin-configurar" | "caducado" | "permiso" | "perfil" | "varias" | "guardar" | "error";

export async function completeInstagramConnection(input: {
  code: string | null;
  error: string | null;
  state: string | null;
  cookie: string | undefined;
  redirectUri: string;
}): Promise<InstagramConnectResult> {
  const keys = instagramKeys();
  if (!keys) return "sin-configurar";
  const { supabase, userId } = await requireUser();
  if (!input.state || input.cookie !== stateCookie(input.state, userId)) return "caducado";
  if (input.error) return "denegado";
  if (!input.code) return "error";

  try {
    const { token, expiresAt, igUserId, name } = await exchangeInstagramCode(input.code, input.redirectUri, keys);
    const { error } = await supabase.from("instagram_accounts").upsert(
      {
        user_id: userId,
        name: name.slice(0, 200),
        ig_user_id: igUserId,
        token: encryptToken(token, keys.secret, userId, "instagram-token"),
        expires_at: expiresAt,
      },
      { onConflict: "user_id" },
    );
    if (!error) return "conectado";
    console.error("Instagram: no se guardó la conexión", error.code, error.message);
    return "guardar";
  } catch (error) {
    console.error("Instagram: no se pudo conectar", error instanceof Error ? error.message : error);
    return error instanceof InstagramConnectError ? error.step : "error";
  }
}
