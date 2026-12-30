import "server-only";
import { PublishError } from "./social-publish";

// Todo lo que se habla con Instagram (spec 026): «Instagram API with Unified Login», gratis; es la única opción sin
// página de Facebook que Meta ofrece a las apps nuevas. Para publicar solo en la cuenta propia basta el acceso estándar.
// Si Meta la cambia, solo hay que tocar este archivo.

const API = "https://graph.facebook.com/v27.0";
/** Fecha que se guarda si el permiso no caduca, que es lo normal: lo decide la configuración de la app de Meta. */
const NEVER = "9999-12-30T00:00:00.000Z";
const TIMEOUT_MS = 20_000;
/** Cuánto se espera a que Instagram prepare las imágenes, y cada cuánto se pregunta. */
const READY_MS = 90_000;
const POLL_MS = 3_000;

export class InstagramError extends PublishError {}

/** Fallo al conectar, con el paso en el que se quedó para decirlo en Ajustes. */
export class InstagramConnectError extends Error {
  constructor(
    readonly step: "permiso" | "perfil" | "varias",
    detail: string,
  ) {
    super(detail);
  }
}

/** Las claves de la app de Meta y su configuración de inicio de sesión (`config_id`), o null si falta algo. */
export function instagramKeys() {
  const id = process.env.INSTAGRAM_APP_ID;
  const secret = process.env.INSTAGRAM_APP_SECRET;
  const configId = process.env.INSTAGRAM_CONFIG_ID;
  return id && secret && configId ? { id, secret, configId } : null;
}

/** La pantalla de Meta: qué permisos pide lo dice la configuración. `prompt=login` deja elegir Instagram o Facebook. */
export function instagramAuthorizeUrl(keys: { id: string; configId: string }, redirectUri: string, state: string) {
  const query = new URLSearchParams({ client_id: keys.id, config_id: keys.configId, redirect_uri: redirectUri, response_type: "code", override_default_response_type: "true", prompt: "login", state });
  return `https://www.facebook.com/dialog/oauth?${query}`;
}

const call = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type MetaError = { error?: { code?: number; message?: string; error_user_msg?: string }; error_message?: string };
/** Solo el código y la explicación de Meta: ahí no viajan ni las claves ni el permiso. */
async function detail(response: Response) {
  const body = (await response.json().catch(() => ({}))) as MetaError;
  return { code: body.error?.code, text: body.error?.error_user_msg ?? body.error?.message ?? body.error_message ?? `error ${response.status}` };
}

/** Canjea el código de la vuelta por el permiso y pregunta qué cuenta de Instagram se ha compartido. */
export async function exchangeInstagramCode(code: string, redirectUri: string, keys: { id: string; secret: string }) {
  const query = new URLSearchParams({ client_id: keys.id, client_secret: keys.secret, redirect_uri: redirectUri, code });
  const response = await call(`${API}/oauth/access_token?${query}`);
  if (!response.ok) throw new InstagramConnectError("permiso", `access_token: ${(await detail(response)).text}`);
  const { access_token: token, expires_in: seconds } = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!token) throw new InstagramConnectError("permiso", "access_token sin permiso");

  const accounts = await call(`${API}/me/assigned_instagram_accounts?fields=id,username`, { headers: auth(token) });
  if (!accounts.ok) throw new InstagramConnectError("perfil", `assigned_instagram_accounts: ${(await detail(accounts)).text}`);
  const { data } = (await accounts.json()) as { data?: Array<{ id?: string; username?: string }> };
  // Si se han compartido varias no se elige por el usuario: publicar en la que no es sería peor que no conectar.
  if (data && data.length > 1) throw new InstagramConnectError("varias", "hay más de una cuenta compartida");
  if (!data?.[0]?.id) throw new InstagramConnectError("perfil", "ninguna cuenta compartida");
  return { token, expiresAt: seconds ? new Date(Date.now() + seconds * 1000).toISOString() : NEVER, igUserId: data[0].id, name: data[0].username ?? "" };
}

/** Llamada que prepara la publicación: si falla, seguro que no ha salido nada. */
async function prepare<T>(url: string, token: string, body?: object): Promise<T> {
  const response = await call(url, body ? { method: "POST", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify(body) } : { headers: auth(token) });
  if (!response.ok) throw rejected(await detail(response));
  return (await response.json()) as T;
}

const rejected = ({ code, text }: { code?: number; text: string }) =>
  new InstagramError(code === 190 ? "El permiso de Instagram ya no vale: vuelve a conectar en Ajustes" : `Instagram lo ha rechazado: ${text}`);

/** Espera a que Instagram haya descargado y preparado las imágenes. */
async function waitReady(container: string, token: string) {
  for (const limit = Date.now() + READY_MS; Date.now() < limit; await new Promise((done) => setTimeout(done, POLL_MS))) {
    const { status_code: status } = await prepare<{ status_code?: string }>(`${API}/${container}?fields=status_code`, token);
    if (status === "FINISHED") return;
    if (status === "ERROR" || status === "EXPIRED") throw new InstagramError("Instagram no ha podido preparar las imágenes");
  }
  throw new InstagramError("Instagram ha tardado demasiado en preparar las imágenes");
}

export type InstagramImage = { url: string; alt: string };

/**
 * Publica una imagen o un carrusel y devuelve su enlace. Hasta `media_publish` no sale nada; si esa llamada se corta o
 * Instagram falla por dentro, no se sabe si salió: el error va marcado como `unknown` y nadie la reintenta solo.
 */
export async function publishToInstagram(token: string, igUserId: string, caption: string, images: InstagramImage[]): Promise<string | null> {
  const media = `${API}/${igUserId}/media`;
  const image = ({ url, alt }: InstagramImage) => ({ image_url: url, ...(alt ? { alt_text: alt } : {}) });
  let container: { id: string };
  if (images.length === 1) {
    container = await prepare(media, token, { ...image(images[0]), caption });
  } else {
    // Una a una: el orden de `children` es el del carrusel y así un fallo no deja llamadas a medias.
    const children: string[] = [];
    for (const item of images) children.push((await prepare<{ id: string }>(media, token, { ...image(item), is_carousel_item: true })).id);
    for (const child of children) await waitReady(child, token);
    container = await prepare(media, token, { media_type: "CAROUSEL", children: children.join(","), caption });
  }
  await waitReady(container.id, token);

  let response: Response;
  try {
    response = await call(`${API}/${igUserId}/media_publish`, { method: "POST", headers: { ...auth(token), "Content-Type": "application/json" }, body: JSON.stringify({ creation_id: container.id }) });
  } catch {
    throw new InstagramError("Instagram no ha respondido", true);
  }
  if (response.status >= 500) throw new InstagramError(`Instagram ha fallado (error ${response.status})`, true);
  if (!response.ok) throw rejected(await detail(response));

  // Ya está publicado: quedarse sin el enlace no es un fallo.
  try {
    const { id } = (await response.json()) as { id: string };
    const { permalink } = await prepare<{ permalink?: string }>(`${API}/${id}?fields=permalink`, token);
    return permalink && isInstagramUrl(permalink) ? permalink : null;
  } catch {
    return null;
  }
}

export function isInstagramUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && (hostname === "instagram.com" || hostname.endsWith(".instagram.com"));
  } catch {
    return false;
  }
}
