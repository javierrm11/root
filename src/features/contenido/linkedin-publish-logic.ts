// Reglas de la publicación en LinkedIn (spec 023) y en Instagram (spec 026): cuándo toca, en qué estado está un post, qué se puede hacer con él
// y hasta cuándo vale el permiso. Puro (sin servidor).
import { todayISO } from "@/lib/dates";
import { APP_TIMEZONE } from "@/lib/env";
import type { SocialPost } from "@/lib/types";

/** Un programado con más retraso que esto ya no se publica solo. */
export const MAX_LATE_MS = 6 * 3_600_000;
/** Una reserva más vieja que esto sin resultado es una publicación que se quedó a medias. */
export const STALE_CLAIM_MS = 10 * 60_000;
/** Días antes de que caduque el permiso en los que se avisa. */
export const EXPIRY_WARNINGS = [7, 1];

export const UNKNOWN_RESULT = "No se sabe si se publicó. Mira tu perfil antes de reintentar";
export const TOO_LATE = "Se pasó la hora";

/** Diferencia entre la hora de pared en Madrid y UTC en un instante. */
function zoneOffset(instant: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
  return Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute")) - Math.floor(instant / 60_000) * 60_000;
}

/** El instante que corresponde a «ese día a esa hora» en Madrid (con su horario de verano o de invierno). */
export function publishInstant(day: string, time: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hour, minute);
  // Dos pasadas: la primera estimación puede caer al otro lado del cambio de hora.
  const first = wall - zoneOffset(wall);
  return new Date(wall - zoneOffset(first));
}

export type LinkedinPostState = "pendiente" | "paso" | "programado" | "publicando" | "fallo" | "publicado";

type StateFields = Pick<SocialPost, "publish_date" | "published_at" | "scheduled_at" | "claimed_at" | "publish_error">;

export function postState(post: StateFields, now = new Date()): LinkedinPostState {
  if (post.published_at) return "publicado";
  if (post.claimed_at) return now.getTime() - new Date(post.claimed_at).getTime() < STALE_CLAIM_MS ? "publicando" : "fallo";
  if (post.publish_error) return "fallo";
  if (post.scheduled_at) return "programado";
  return post.publish_date < todayISO(now) ? "paso" : "pendiente";
}

/** El motivo que se enseña en un post fallido (una reserva caducada no llegó a guardar ninguno). */
export const failureReason = (post: StateFields) => post.publish_error ?? (post.claimed_at ? UNKNOWN_RESULT : null);

export type PublishAction = "programar" | "publicar" | "desprogramar" | null;

/** El botón de publicación que toca: programar si la hora no ha llegado, publicar ahora si ya pasó. */
export function publishAction(state: LinkedinPostState, instant: Date, now = new Date()): PublishAction {
  if (state === "publicado" || state === "publicando") return null;
  if (state === "programado") return "desprogramar";
  return instant.getTime() > now.getTime() ? "programar" : "publicar";
}

export const isExpired = (expiresAt: string, now = new Date()) => new Date(expiresAt).getTime() <= now.getTime();

/** null si se puede programar para ese instante; si no, el motivo. */
export function scheduleError(expiresAt: string | null, instant: Date, now = new Date(), label = "LinkedIn"): string | null {
  if (!expiresAt) return `Conecta ${label} en Ajustes`;
  if (isExpired(expiresAt, now)) return `El permiso de ${label} ha caducado: vuelve a conectar en Ajustes`;
  if (instant.getTime() <= now.getTime()) return "Esa hora ya pasó: usa «Publicar ahora»";
  if (new Date(expiresAt).getTime() <= instant.getTime()) return `Vuelve a conectar ${label}: el permiso caduca antes de ese día`;
  return null;
}

/**
 * «Programar todas»: los posts pendientes que se pueden programar (`ready`) y cuántos se quedan fuera porque el permiso
 * caduca antes. Los fallidos no entran: puede que ya estén en LinkedIn, así que se deciden uno a uno.
 */
export function bulkSchedule<T extends StateFields & Pick<SocialPost, "publish_time">>(posts: T[], expiresAt: string | null, now = new Date()) {
  const waiting = posts.filter(
    (p) => postState(p, now) === "pendiente" && publishInstant(p.publish_date, p.publish_time).getTime() > now.getTime(),
  );
  const ready = waiting.filter((p) => !scheduleError(expiresAt, publishInstant(p.publish_date, p.publish_time), now));
  return { ready, left: waiting.length - ready.length };
}
