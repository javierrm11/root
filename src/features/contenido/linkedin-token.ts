// El permiso de LinkedIn se guarda cifrado (spec 023): AES-256-GCM con una clave derivada del secreto de la app de
// LinkedIn y atado a su usuario, así que ni la base de datos sola ni otra fila sirven para usarlo. Solo servidor.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const VERSION = "v1";

/** Para qué es el permiso: cada red deriva su propia clave. */
type Purpose = "linkedin-token" | "instagram-token";

const keyFrom = (secret: string, purpose: Purpose) => Buffer.from(hkdfSync("sha256", secret, "root", purpose, 32));

export function encryptToken(token: string, secret: string, userId: string, purpose: Purpose = "linkedin-token") {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret, purpose), iv);
  cipher.setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
}

/** Lanza si la clave o el usuario no son los que cifraron, o si el texto se ha tocado. */
export function decryptToken(stored: string, secret: string, userId: string, purpose: Purpose = "linkedin-token") {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Permiso no válido");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret, purpose), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
