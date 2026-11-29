import "server-only";
import { AI_FEATURES, NOTIFICATIONS, keysOf, type AiFeature, type NotificationKind } from "@/lib/constants";
import { requireUser } from "@/lib/supabase/server";

const allOn = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>;
const DEFAULTS = { ai: allOn(keysOf(AI_FEATURES)), notifications: { ...allOn(keysOf(NOTIFICATIONS)), gym: false } };

/** Preferencias del usuario, con valores por defecto si aún no hay fila. */
export async function getSettings(): Promise<{ ai: Record<AiFeature, boolean>; notifications: Record<NotificationKind, boolean> }> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("settings").select("ai, notifications").maybeSingle();
  return {
    ai: { ...DEFAULTS.ai, ...(data?.ai ?? {}) },
    notifications: { ...DEFAULTS.notifications, ...(data?.notifications ?? {}) },
  };
}

/** Secreto del conector de Claude de este usuario (null si aún no lo ha creado). */
export async function getMcpSecret() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("settings").select("mcp_secret").maybeSingle();
  return (data?.mcp_secret as string | null | undefined) ?? null;
}
