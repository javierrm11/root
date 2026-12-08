// Currículum (spec 013): reglas puras.
import type { UploadedFile } from "@/lib/form";
import { NOT_PDF, RESUME_FOLDER } from "./input";

/**
 * null si vale; si no, el mensaje de error. Exige la carpeta curriculum del usuario: al cambiar o borrar el CV
 * se borra su archivo, y no puede ser uno de otro módulo.
 */
export function resumeUploadError(file: UploadedFile | null, userId: string): string | null {
  const folder = `${userId}/${RESUME_FOLDER}/`;
  // Detrás de la carpeta, solo lo que genera la subida: un «%2e%2e» se convertiría en «..» al descargar.
  if (!file || !file.path.startsWith(folder) || !/^[\w.-]+$/.test(file.path.slice(folder.length))) return "Elige un archivo";
  if (file.mime !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) return NOT_PDF;
  return null;
}

/** true si la recomendación es anterior al CV actual, o si ya no hay CV. */
export function fromOldResume(adviceCreatedAt: string, uploadedAt: string | null): boolean {
  // Se comparan instantes: Postgres y JavaScript escriben la zona horaria de forma distinta.
  return !uploadedAt || Date.parse(adviceCreatedAt) < Date.parse(uploadedAt);
}
