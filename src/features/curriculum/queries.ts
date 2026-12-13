import "server-only";
import { previewPdfPage } from "@/features/estudios/figures";
import { pdfText } from "@/features/estudios/file-text";
import { FILES_BUCKET } from "@/lib/env";
import { plural } from "@/lib/format";
import { signPaths } from "@/lib/storage";
import { must, requireUser, type Db } from "@/lib/supabase/server";
import type { Education, Project, Resume, ResumeAdvice } from "@/lib/types";
import { NO_RESUME, UNREADABLE_PDF } from "./input";
import { fromOldResume } from "./logic";

// Lecturas del currículum (spec 013). `content_md` lleva datos personales: la pantalla nunca lo pide.

/** Lo que se le manda a Claude del texto del CV. */
const TEXT_LIMIT = 45_000;
const NO_TEXT = "El PDF no tiene texto (escaneado o hecho con imágenes): míralo con ver_pagina_curriculum (pagina 1, 2…).";
const TRIMMED = "El texto está recortado: mira el resto con ver_pagina_curriculum.";
const NOT_DOWNLOADED = "No se ha podido descargar el currículum";

/** Bytes de un archivo del CV, o null si no se puede descargar. */
export async function downloadResume(supabase: Db, path: string) {
  const { data } = await supabase.storage.from(FILES_BUCKET).download(path);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

/** Pantalla /empleo/curriculum: el CV (con un enlace para verlo) y las recomendaciones, de la más nueva a la más antigua. */
export async function getResumeScreen() {
  const { supabase, userId } = await requireUser();
  const [resume, advice] = await Promise.all([
    supabase
      .from("resumes")
      .select("file_path, file_name, uploaded_at")
      .maybeSingle()
      .then(must<Pick<Resume, "file_path" | "file_name" | "uploaded_at"> | null>),
    supabase
      .from("resume_advice")
      .select("id, kind, title, body, created_at")
      .order("created_at", { ascending: false })
      .then(must<Array<Pick<ResumeAdvice, "id" | "kind" | "title" | "body" | "created_at">>>),
  ]);
  const urls = await signPaths(supabase, [resume?.file_path]);
  return {
    userId,
    resume: resume && { fileName: resume.file_name, uploadedAt: resume.uploaded_at, url: urls.get(resume.file_path) ?? null },
    advice: advice.map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      body: a.body,
      createdAt: a.created_at,
      old: fromOldResume(a.created_at, resume?.uploaded_at ?? null),
    })),
  };
}

type StoredResume = Pick<Resume, "file_path" | "file_name" | "content_md" | "uploaded_at">;

const loadResume = (supabase: Db) =>
  supabase.from("resumes").select("file_path, file_name, content_md, uploaded_at").maybeSingle().then(must<StoredResume | null>);

/** Texto del CV: el guardado o, si no lo hay, se lee ahora y se guarda. `text` null = el PDF no tiene texto. */
async function resumeText(supabase: Db, resume: StoredResume): Promise<{ text: string | null } | { error: string }> {
  if (resume.content_md) return { text: resume.content_md };
  const bytes = await downloadResume(supabase, resume.file_path);
  if (!bytes) return { error: NOT_DOWNLOADED };
  let text: string | null;
  try {
    text = await pdfText(bytes);
  } catch {
    return { error: UNREADABLE_PDF };
  }
  // Se filtra por la ruta: si el CV se ha cambiado mientras tanto, este texto ya no es el suyo.
  if (text) await supabase.from("resumes").update({ content_md: text }).eq("file_path", resume.file_path);
  return { text };
}

/** ver_curriculum: el texto del CV, la formación, los proyectos (sin clientes ni dinero) y lo ya recomendado. */
export async function resumeForClaude() {
  const { supabase } = await requireUser();
  const resume = await loadResume(supabase);
  if (!resume) return { error: NO_RESUME };

  const [read, education, projects, advice] = await Promise.all([
    resumeText(supabase, resume),
    supabase
      .from("education")
      .select("title, kind, level, center, start_year, end_year, hours, grade")
      .order("start_year", { ascending: false, nullsFirst: false })
      .then(must<Array<Pick<Education, "title" | "kind" | "level" | "center" | "start_year" | "end_year" | "hours" | "grade">>>),
    // Solo estas columnas: ni cliente, ni presupuesto, ni descripción (DP-6).
    supabase
      .from("projects")
      .select("name, tech, status")
      .order("created_at", { ascending: false })
      .then(must<Array<Pick<Project, "name" | "tech" | "status">>>),
    supabase
      .from("resume_advice")
      .select("kind, title, created_at")
      .order("created_at", { ascending: false })
      .then(must<Array<Pick<ResumeAdvice, "kind" | "title" | "created_at">>>),
  ]);
  if ("error" in read) return read;
  const { text } = read;

  return {
    archivo: resume.file_name,
    subido: resume.uploaded_at,
    texto: text && text.slice(0, TEXT_LIMIT),
    aviso: !text ? NO_TEXT : text.length > TEXT_LIMIT ? TRIMMED : null,
    formacion: education.map((e) => ({
      titulo: e.title,
      tipo: e.kind,
      nivel: e.level,
      centro: e.center,
      desde: e.start_year,
      hasta: e.end_year,
      horas: e.hours,
      nota: e.grade,
    })),
    proyectos: projects.map((p) => ({ nombre: p.name, tecnologias: p.tech, estado: p.status })),
    recomendaciones_anteriores: advice.map((a) => ({ tipo: a.kind, titulo: a.title, fecha: a.created_at })),
  };
}

/** ver_pagina_curriculum: una página del CV como imagen. */
export async function resumePageForClaude(page: number) {
  const { supabase } = await requireUser();
  const resume = await loadResume(supabase);
  if (!resume) return { error: NO_RESUME };
  const bytes = await downloadResume(supabase, resume.file_path);
  if (!bytes) return { error: NOT_DOWNLOADED };
  const preview = await previewPdfPage(bytes, page).catch(() => null);
  if (!preview) return { error: UNREADABLE_PDF };
  if (!preview.data) return { error: `El currículum tiene ${plural(preview.pages, "página")}` };
  return {
    text: `«${resume.file_name}» · página ${page} de ${preview.pages}.`,
    imagen: { data: preview.data, mimeType: "image/png" as const },
  };
}
