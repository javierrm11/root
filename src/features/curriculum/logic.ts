// STUB de la spec 013 (paso de tests): solo las firmas.
import type { UploadedFile } from "@/lib/form";

/** null si vale; si no, el mensaje de error. */
export function resumeUploadError(file: UploadedFile | null, userId: string): string | null {
  void [file, userId];
  throw new Error("no implementado");
}

/** true si la recomendación es anterior al CV actual, o si ya no hay CV. */
export function fromOldResume(adviceCreatedAt: string, uploadedAt: string | null): boolean {
  void [adviceCreatedAt, uploadedAt];
  throw new Error("no implementado");
}
