import "server-only";
import { signPaths } from "@/lib/storage";
import { must, requireUser } from "@/lib/supabase/server";
import type { InstagramAccount, InstagramPost } from "@/lib/types";
import { InstagramError, instagramKeys, publishToInstagram } from "./instagram-api";
import { isExpired } from "./linkedin-publish-logic";
import { expiryWarning, type AccountSummary } from "./linkedin-publish";
import { decryptToken } from "./linkedin-token";
import { createPublisher } from "./social-publish";

// Publicar en Instagram (spec 026). La reserva, la hora y los fallos son comunes con LinkedIn (social-publish.ts).

export async function getInstagramAccount(): Promise<AccountSummary | null> {
  const { supabase } = await requireUser();
  const account = await supabase
    .from("instagram_accounts")
    .select("name, expires_at")
    .maybeSingle()
    .then(must<Pick<InstagramAccount, "name" | "expires_at"> | null>);
  return account && { name: account.name, expiresAt: account.expires_at, expired: isExpired(account.expires_at) };
}

/** El permiso descifrado, o el motivo por el que no se puede usar. */
async function credentials() {
  const { supabase, userId } = await requireUser();
  const keys = instagramKeys();
  if (!keys) throw new InstagramError("Instagram no está configurado en el servidor");
  const account = await supabase.from("instagram_accounts").select("*").maybeSingle().then(must<InstagramAccount | null>);
  if (!account) throw new InstagramError("Conecta Instagram en Ajustes");
  if (isExpired(account.expires_at)) throw new InstagramError("El permiso de Instagram ha caducado: vuelve a conectar en Ajustes");
  try {
    return { account, token: decryptToken(account.token, keys.secret, userId, "instagram-token") };
  } catch {
    throw new InstagramError("Vuelve a conectar Instagram en Ajustes");
  }
}

export const instagram = createPublisher<InstagramPost>({
  label: "Instagram",
  table: "instagram_posts",
  url: "/contenido/instagram",
  validUntil: async () => (await getInstagramAccount())?.expiresAt ?? null,
  clear: { permalink: null },
  send: async (post, { supabase }) => {
    const { token, account } = await credentials();
    // Instagram descarga las imágenes él mismo: se le da una dirección temporal de cada una.
    const urls = await signPaths(supabase, post.image_paths);
    const images = post.image_paths.map((path, i) => ({ url: urls.get(path) ?? "", alt: post.image_alts[i] ?? "" }));
    if (!images.length || images.some((i) => !i.url)) throw new InstagramError("No se encuentran las imágenes del post");
    return { permalink: await publishToInstagram(token, account.ig_user_id, post.body, images) };
  },
});
export const { publishDue } = instagram;

/** Para el resumen de la mañana: el aviso de que el permiso está a punto de caducar, o nada (lo normal: no caduca). */
export const instagramExpiryNotice = async (today: string) => expiryWarning("Instagram", (await getInstagramAccount())?.expiresAt, today);
