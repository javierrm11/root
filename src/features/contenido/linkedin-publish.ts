import "server-only";
import { todayISO, daysBetween } from "@/lib/dates";
import { FILES_BUCKET } from "@/lib/env";
import type { NewNotification } from "@/lib/notify";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { LinkedinAccount, LinkedinPost } from "@/lib/types";
import { createShare, LinkedinError, linkedinKeys, uploadImage } from "./linkedin-api";
import { EXPIRY_WARNINGS, isExpired } from "./linkedin-publish-logic";
import { decryptToken } from "./linkedin-token";
import { createPublisher } from "./social-publish";

// Publicar en LinkedIn (spec 023). La reserva, la hora y los fallos son comunes con Instagram (social-publish.ts).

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

export const linkedin = createPublisher<LinkedinPost>({
  label: "LinkedIn",
  table: "linkedin_posts",
  url: "/contenido/linkedin",
  validUntil: async () => (await getLinkedinAccount())?.expiresAt ?? null,
  clear: { linkedin_urn: null },
  send: async (post, { supabase, userId }) => {
    const { token, author } = await accessToken(supabase, userId);
    let image: { asset: string; alt: string } | undefined;
    if (post.image_path) {
      const file = await supabase.storage.from(FILES_BUCKET).download(post.image_path);
      if (file.error) throw new LinkedinError("No se encuentra la imagen del post");
      image = { asset: await uploadImage(token, author, file.data), alt: post.image_alt ?? "" };
    }
    return { linkedin_urn: (await createShare(token, author, post.body, image)) || null };
  },
});
export const { publishDue } = linkedin;

/** Para el resumen de la mañana: el aviso de que el permiso está a punto de caducar, o nada. */
export const expiryNotice = async (today: string) => expiryWarning("LinkedIn", (await getLinkedinAccount())?.expiresAt, today);

/** El mismo aviso para cualquiera de las dos redes. */
export function expiryWarning(label: string, expiresAt: string | undefined, today: string): NewNotification | null {
  if (!expiresAt) return null;
  const days = daysBetween(today, todayISO(new Date(expiresAt)));
  if (!EXPIRY_WARNINGS.includes(days)) return null;
  return {
    kind: "contenido",
    title: days === 1 ? `Mañana caduca tu permiso de ${label}` : `Tu permiso de ${label} caduca en ${days} días`,
    body: "Vuelve a conectar en Ajustes para que los posts programados sigan saliendo.",
    url: "/ajustes",
  };
}
