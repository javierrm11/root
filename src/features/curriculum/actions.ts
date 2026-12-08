"use server";

import { pdfText } from "@/features/estudios/file-text";
import { invalid, mutate, type ActionResult } from "@/lib/actions";
import { uploadedFile } from "@/lib/form";
import { removePaths } from "@/lib/storage";
import { must, type Db } from "@/lib/supabase/server";
import type { Resume } from "@/lib/types";
import { NO_RESUME, RESUME_FOLDER, ResumeAdviceInput, UNREADABLE_PDF } from "./input";
import { resumeUploadError } from "./logic";
import { downloadResume } from "./queries";

/** Borra un archivo del CV. Fuera de {user_id}/curriculum/ no borra nunca: sería de otro módulo. */
async function removeResumeFile(supabase: Db, userId: string, path: string | null | undefined) {
  if (path?.startsWith(`${userId}/${RESUME_FOLDER}/`)) await removePaths(supabase, [path]);
}

const currentResume = (supabase: Db) =>
  supabase.from("resumes").select("file_path").maybeSingle().then(must<Pick<Resume, "file_path"> | null>);

/**
 * Guarda el CV que el navegador ya ha subido a Storage y borra el anterior (solo hay uno).
 * Si no vale, borra lo subido. El texto se saca aquí, que de paso comprueba que el PDF se abre.
 */
export async function saveResume(fd: FormData): Promise<ActionResult> {
  return mutate(async ({ supabase, userId }) => {
    const file = uploadedFile(fd, userId);
    const previous = await currentResume(supabase);
    // Lo que se rechaza se borra, salvo que sea el archivo del CV que ya está guardado.
    const discard = async (path: string | undefined) => {
      if (path !== previous?.file_path) await removeResumeFile(supabase, userId, path);
    };
    const rejected = resumeUploadError(file, userId);
    if (!file || rejected) {
      await discard(file?.path);
      return invalid(rejected ?? "Elige un archivo");
    }

    const bytes = await downloadResume(supabase, file.path);
    // undefined = no se ha podido abrir; null = es un PDF sin texto, que sí vale.
    const content = bytes ? await pdfText(bytes).catch(() => undefined) : undefined;
    if (content === undefined) {
      await discard(file.path);
      return invalid(UNREADABLE_PDF);
    }

    const result = await supabase
      .from("resumes")
      .upsert(
        // Postgres no admite el carácter nulo, que algún PDF trae en su texto.
        { file_path: file.path, file_name: file.name, content_md: content?.replaceAll("\u0000", "") ?? null, uploaded_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    // El anterior se borra después de guardar: si falla, sigue estando el CV de antes.
    if (result.error) await discard(file.path);
    else if (previous?.file_path !== file.path) await removeResumeFile(supabase, userId, previous?.file_path);
    return result;
  });
}

/** Quita el CV y su archivo. Las recomendaciones se quedan. */
export async function deleteResume(): Promise<ActionResult> {
  return mutate(async ({ supabase, userId }) => {
    const previous = await currentResume(supabase);
    const result = await supabase.from("resumes").delete().eq("user_id", userId);
    if (!result.error) await removeResumeFile(supabase, userId, previous?.file_path);
    return result;
  });
}

/** Guarda una recomendación sobre el CV (la usa Claude por MCP). Sin CV subido no hay a qué referirse. */
export async function saveResumeAdvice(input: unknown): Promise<{ error: string } | { id: string }> {
  const parsed = ResumeAdviceInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { tipo, titulo, texto } = parsed.data;
  let id = "";
  const result = await mutate(async ({ supabase }) => {
    if (!(await currentResume(supabase))) return invalid(NO_RESUME);
    const row = await supabase
      .from("resume_advice")
      .insert({ kind: tipo, title: titulo, body: texto })
      .select("id")
      .single()
      .then(must<{ id: string }>);
    id = row.id;
  });
  return result?.error ? { error: result.error } : { id };
}
