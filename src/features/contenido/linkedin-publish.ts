import "server-only";
import { todayISO, daysBetween } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import { notify, type NewNotification } from "@/lib/notify";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { LinkedinAccount, LinkedinPost } from "@/lib/types";
import { createShare, LinkedinError, linkedinKeys, uploadImage } from "./linkedin-api";
import { EXPIRY_WARNINGS, isExpired, MAX_LATE_MS, STALE_CLAIM_MS, TOO_LATE, UNKNOWN_RESULT } from "./linkedin-publish-logic";
import { decryptToken } from "./linkedin-token";

// Publicar en LinkedIn (spec 023). Regla de oro: un post se RESERVA (claimed_at) antes de llamar a LinkedIn y no se
// reintenta solo, así que nunca sale dos veces.

const URL_TAB = "/contenido/linkedin";

export type AccountSummary = { name: string; expiresAt: string; expired: boolean };

/** La conexión del usuario, sin el permiso: es lo único que ven las pantallas. */
export async function getLinkedinAccount(): Promise<AccountSummary | null> {
  const { supabase } = await requireUser();
  const account = await supabase
    .from("linkedin_accounts")
    .select("name, expires_at")
    .maybeSingle()
    .then(must<Pick<LinkedinAccount, "name" | "expires_at"> | null>);
  return account && { name: account.name, expiresAt: account.expires_at, expired: isExpired(account.expires_at) };
}

/** Las reservas anteriores a este instante se dan por perdidas. */
const staleBefore = (now = new Date()) => new Date(now.getTime() - STALE_CLAIM_MS).toISOString();

/** Suelta la reserva caducada de un post para que el usuario pueda volver a programarlo o publicarlo. */
export const releaseStaleClaim = (supabase: Db, id: string) =>
  supabase.from("linkedin_posts").update({ claimed_at: null }).eq("id", id).lt("claimed_at", staleBefore());

/** Un aviso que falla no puede estropear la publicación. */
const tell = (supabase: Db, title: string, body: string) =>
  notify(supabase, { kind: "contenido", title, body, url: URL_TAB }).catch(() => {});

async function accessToken(supabase: Db, userId: string) {
  const keys = linkedinKeys();
  if (!keys) throw new LinkedinError("LinkedIn no está configurado en el servidor");
  const account = await supabase
    .from("linkedin_accounts")
    .select("token, member_urn, expires_at")
    .maybeSingle()
    .then(must<Pick<LinkedinAccount, "token" | "member_urn" | "expires_at"> | null>);
  if (!account) throw new LinkedinError("Conecta LinkedIn en Ajustes");
  if (isExpired(account.expires_at)) throw new LinkedinError("El permiso de LinkedIn ha caducado: vuelve a conectar en Ajustes");
  try {
    return { token: decryptToken(account.token, keys.secret, userId), author: account.member_urn };
  } catch {
    throw new LinkedinError("Vuelve a conectar LinkedIn en Ajustes");
  }
}

/**
 * Publica un post YA RESERVADO y apunta el resultado. No lanza: el fallo queda en el post (publish_error),
 * deja de estar programado y llega un aviso.
 */
export async function publishClaimed(post: LinkedinPost): Promise<boolean> {
  const { supabase, userId } = await requireUser();
  try {
    const { token, author } = await accessToken(supabase, userId);
    let image: { asset: string; alt: string } | undefined;
    if (post.image_path) {
      const file = await supabase.storage.from(FILES_BUCKET).download(post.image_path);
      if (file.error) throw new LinkedinError("No se encuentra la imagen del post");
      image = { asset: await uploadImage(token, author, file.data), alt: post.image_alt ?? "" };
    }
    const urn = await createShare(token, author, post.body, image);
    // Ya está en LinkedIn: si apuntarlo falla, el post sale como «mira tu perfil».
    const saved = await supabase
      .from("linkedin_posts")
      .update({ published_at: new Date().toISOString(), linkedin_urn: urn || null, scheduled_at: null, claimed_at: null, publish_error: null })
      .eq("id", post.id);
    if (saved.error) throw new LinkedinError(UNKNOWN_RESULT, true);
    await tell(supabase, "Publicado en LinkedIn", `«${post.title}»`);
    return true;
  } catch (error) {
    // createShare marca sus cortes como `unknown`; cualquier otro fallo es de antes de publicar.
    const reason = !(error instanceof LinkedinError) ? "No se pudo conectar con LinkedIn" : error.unknown ? UNKNOWN_RESULT : error.message;
    await supabase.from("linkedin_posts").update({ scheduled_at: null, claimed_at: null, publish_error: reason }).eq("id", post.id);
    await tell(supabase, "No se publicó en LinkedIn", `«${post.title}»: ${reason}`);
    return false;
  }
}

/** La pasada del programador para un usuario: los programados cuya hora ha llegado. */
export async function publishDue(now = new Date()) {
  const { supabase } = await requireUser();
  const nowIso = now.toISOString();
  const result = { publicados: 0, fallidos: 0 };

  // Publicaciones que se quedaron a medias: no se repiten, se le pide al usuario que mire su perfil.
  const lost = await supabase
    .from("linkedin_posts")
    .update({ scheduled_at: null, claimed_at: null, publish_error: UNKNOWN_RESULT })
    .is("published_at", null)
    .lt("claimed_at", staleBefore(now))
    .select("title")
    .then(must<Array<{ title: string }>>);
  // Los que llegan demasiado tarde (el programador ha estado parado) tampoco salen.
  const late = await supabase
    .from("linkedin_posts")
    .update({ scheduled_at: null, publish_error: TOO_LATE })
    .is("published_at", null)
    .is("claimed_at", null)
    .lt("scheduled_at", new Date(now.getTime() - MAX_LATE_MS).toISOString())
    .select("title")
    .then(must<Array<{ title: string }>>);
  for (const { title } of lost) await tell(supabase, "No se publicó en LinkedIn", `«${title}»: ${UNKNOWN_RESULT}`);
  for (const { title } of late) await tell(supabase, "No se publicó en LinkedIn", `«${title}»: ${TOO_LATE}`);
  result.fallidos = lost.length + late.length;

  const due = await supabase
    .from("linkedin_posts")
    .select("id")
    .is("published_at", null)
    .is("claimed_at", null)
    .lte("scheduled_at", nowIso)
    .order("scheduled_at")
    .then(must<Array<{ id: string }>>);
  for (const { id } of due) {
    // La reserva es atómica y vuelve a mirar las condiciones: otra pasada, o una edición, la dejan sin fila.
    const claimed = await supabase
      .from("linkedin_posts")
      .update({ claimed_at: nowIso, publish_error: null })
      .eq("id", id)
      .is("published_at", null)
      .is("claimed_at", null)
      .lte("scheduled_at", nowIso)
      .select("*")
      .maybeSingle()
      .then(must<LinkedinPost | null>);
    if (!claimed) continue;
    if (await publishClaimed(claimed)) result.publicados++;
    else result.fallidos++;
  }
  return result;
}

/** Para el resumen de la mañana: el aviso de que el permiso está a punto de caducar, o nada. */
export async function expiryNotice(today: string): Promise<NewNotification | null> {
  const account = await getLinkedinAccount();
  if (!account) return null;
  const days = daysBetween(today, todayISO(new Date(account.expiresAt)));
  if (!EXPIRY_WARNINGS.includes(days)) return null;
  return {
    kind: "contenido",
    title: days === 1 ? "Mañana caduca tu permiso de LinkedIn" : `Tu permiso de LinkedIn caduca en ${days} días`,
    body: "Vuelve a conectar en Ajustes para que los posts programados sigan saliendo.",
    url: "/ajustes",
  };
}
