import "server-only";

// Todo lo que se habla con LinkedIn (spec 023): conectar («Sign In with LinkedIn») y publicar («Share on LinkedIn»).
// Es la API de autoservicio, gratis. Si LinkedIn la cambia, solo hay que tocar este archivo.

const OAUTH = "https://www.linkedin.com/oauth/v2";
const API = "https://api.linkedin.com/v2";
const SCOPES = "openid profile w_member_social";
const TIMEOUT_MS = 20_000;

/** Las dos claves de la app de LinkedIn, o null si no está configurada. */
export function linkedinKeys() {
  const id = process.env.LINKEDIN_CLIENT_ID;
  const secret = process.env.LINKEDIN_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

export function authorizeUrl(clientId: string, redirectUri: string, state: string) {
  const query = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri, state, scope: SCOPES });
  return `${OAUTH}/authorization?${query}`;
}

/** Fallo de una publicación. `unknown`: no se sabe si LinkedIn llegó a crearla. */
export class LinkedinError extends Error {
  constructor(
    message: string,
    readonly unknown = false,
  ) {
    super(message);
  }
}

const rejected = (step: string, status: number) =>
  new LinkedinError(status === 401 ? "El permiso de LinkedIn ya no vale: vuelve a conectar" : `${step} (error ${status} de LinkedIn)`);

const call = (url: string, init: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });

const restli = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
  "X-Restli-Protocol-Version": "2.0.0",
});

/** Fallo al conectar, con el paso en el que se quedó para decirlo en Ajustes. */
export class LinkedinConnectError extends Error {
  constructor(
    readonly step: "claves" | "permiso" | "perfil",
    detail: string,
  ) {
    super(detail);
  }
}

/** Canjea el código de la vuelta de LinkedIn por el permiso y pregunta de quién es. */
export async function exchangeCode(code: string, redirectUri: string, keys: { id: string; secret: string }) {
  const tokenResponse = await call(`${OAUTH}/accessToken`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: keys.id, client_secret: keys.secret }),
  });
  if (!tokenResponse.ok) {
    // Solo el código y la explicación de LinkedIn: ahí no viajan ni las claves ni el permiso.
    const body = (await tokenResponse.json().catch(() => ({}))) as { error?: string; error_description?: string };
    const step = tokenResponse.status === 401 || body.error === "invalid_client" ? "claves" : "permiso";
    throw new LinkedinConnectError(step, `accessToken ${tokenResponse.status}: ${body.error ?? ""} ${body.error_description ?? ""}`);
  }
  const { access_token: token, expires_in: seconds } = (await tokenResponse.json()) as { access_token?: string; expires_in?: number };
  if (!token || !seconds) throw new LinkedinConnectError("permiso", "accessToken sin permiso");

  const userResponse = await call(`${API}/userinfo`, { headers: { Authorization: `Bearer ${token}` } });
  if (!userResponse.ok) throw new LinkedinConnectError("perfil", `userinfo ${userResponse.status}`);
  const user = (await userResponse.json()) as { sub?: string; name?: string };
  if (!user.sub) throw new LinkedinConnectError("perfil", "userinfo sin identificador");

  return { token, expiresInSeconds: seconds, memberUrn: `urn:li:person:${user.sub}`, name: user.name ?? "" };
}

/** Registra la imagen y la sube. Devuelve la referencia que se cita en la publicación. */
export async function uploadImage(token: string, author: string, image: Blob): Promise<string> {
  const response = await call(`${API}/assets?action=registerUpload`, {
    method: "POST",
    headers: restli(token),
    body: JSON.stringify({
      registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
        owner: author,
        serviceRelationships: [{ relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" }],
      },
    }),
  });
  if (!response.ok) throw rejected("No se pudo subir la imagen", response.status);
  const { value } = (await response.json()) as {
    value?: { asset?: string; uploadMechanism?: Record<string, { uploadUrl?: string }> };
  };
  const uploadUrl = value?.uploadMechanism?.["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]?.uploadUrl;
  // El permiso viaja en la subida: solo se manda a direcciones de LinkedIn.
  if (!value?.asset || !uploadUrl || !isLinkedinUrl(uploadUrl)) throw new LinkedinError("No se pudo subir la imagen");

  const uploaded = await call(uploadUrl, { method: "PUT", headers: { Authorization: `Bearer ${token}` }, body: image });
  if (!uploaded.ok) throw rejected("No se pudo subir la imagen", uploaded.status);
  return value.asset;
}

export function isLinkedinUrl(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && (hostname === "linkedin.com" || hostname.endsWith(".linkedin.com"));
  } catch {
    return false;
  }
}

/**
 * Crea la publicación, pública. Si la llamada se corta o LinkedIn falla por dentro, no se sabe si salió:
 * el error va marcado como `unknown` y nadie la reintenta solo.
 */
export async function createShare(token: string, author: string, text: string, image?: { asset: string; alt: string }): Promise<string> {
  const share = {
    shareCommentary: { text },
    shareMediaCategory: image ? "IMAGE" : "NONE",
    ...(image ? { media: [{ status: "READY", media: image.asset, description: { text: image.alt } }] } : {}),
  };
  let response: Response;
  try {
    response = await call(`${API}/ugcPosts`, {
      method: "POST",
      headers: restli(token),
      body: JSON.stringify({
        author,
        lifecycleState: "PUBLISHED",
        specificContent: { "com.linkedin.ugc.ShareContent": share },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      }),
    });
  } catch {
    throw new LinkedinError("LinkedIn no ha respondido", true);
  }
  if (response.status >= 500) throw new LinkedinError(`LinkedIn ha fallado (error ${response.status})`, true);
  if (!response.ok) throw rejected("LinkedIn lo ha rechazado", response.status);
  return response.headers.get("x-restli-id") ?? "";
}
