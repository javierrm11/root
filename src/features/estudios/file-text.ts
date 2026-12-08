import "server-only";
import { notFound } from "next/navigation";
import { extractText, getDocumentProxy } from "unpdf";
import { FILES_BUCKET } from "@/lib/env";
import { requireUser, type Db } from "@/lib/supabase/server";
import type { StudyFile } from "@/lib/types";
import { isReadable } from "./logic";

// Texto de los archivos de estudio para que Claude los lea por MCP (study_files.content_md).
// Se extrae con unpdf el de los PDF. Las fotos y los PDF escaneados (o casi todo fórmulas y dibujos)
// no tienen texto útil: Claude mira sus páginas como imagen con ver_pagina.

const pageMark = (n: number) => `--- Página ${n} ---`;
const PAGE_SPLIT = /^--- Página (\d+) ---$/m;
/** Por debajo de esto por página, el PDF es un escaneado o casi todo fórmulas: mejor mirarlo. */
const MIN_CHARS_PER_PAGE = 250;
/** Lo que se devuelve a Claude en cada llamada (≈ 12 000 tokens). */
const SLICE_CHARS = 45_000;

type FileRef = Pick<StudyFile, "id" | "storage_path" | "mime_type">;

async function pdfPages(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((page) => page.replace(/[ \t]+\n/g, "\n").trim());
}

/** Texto de un PDF con una marca por página, o null si no tiene texto. Lanza si no es un PDF. */
export async function pdfText(bytes: Uint8Array) {
  const pages = await pdfPages(bytes);
  if (!pages.some(Boolean)) return null;
  return pages.map((p, i) => `${pageMark(i + 1)}\n${p}`).join("\n\n");
}

/**
 * Lee un archivo de Storage y guarda su texto en la fila. Devuelve el texto,
 * o null si no es un PDF o no tiene texto.
 */
export async function readFileText(supabase: Db, file: FileRef) {
  if (file.mime_type !== "application/pdf") return null;
  const { data: blob } = await supabase.storage.from(FILES_BUCKET).download(file.storage_path);
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const text = await pdfText(bytes);
  if (!text) return null;

  await supabase
    .from("study_files")
    .update({ content_md: text, content_source: "pdf", content_at: new Date().toISOString() })
    .eq("id", file.id);
  return text;
}

/** Divide el texto por las marcas de página (si no las hay, es una sola página). */
function splitPages(text: string) {
  const parts = text.split(PAGE_SPLIT);
  if (parts.length < 3) return [text.trim()];
  const pages: string[] = [];
  for (let i = 1; i < parts.length; i += 2) pages[Number(parts[i]) - 1] = (parts[i + 1] ?? "").trim();
  return Array.from(pages, (p) => p ?? "");
}

/**
 * Texto de un archivo para Claude, desde una página y hasta llenar el trozo.
 * Si aún no se había leído, lo lee ahora y lo guarda.
 */
export async function fileTextForClaude(fileId: string, fromPage = 1) {
  const { supabase } = await requireUser();
  const { data: file } = await supabase
    .from("study_files")
    .select("id, name, kind, storage_path, mime_type, content_md, topics(title), subjects(name)")
    .eq("id", fileId)
    .maybeSingle();
  if (!file) notFound();

  const text = file.content_md ?? (await readFileText(supabase, file));
  if (!text) {
    if (!isReadable(file.mime_type)) return `No se puede leer «${file.name}»: solo se leen PDF e imágenes.`;
    return `«${file.name}» no tiene texto (es una foto o un PDF escaneado). Míralo como imagen con ver_pagina (file_id ${file.id}, pagina 1, 2…).`;
  }

  const pages = splitPages(text);
  const start = Math.min(Math.max(1, fromPage), pages.length);
  let end = start;
  let size = pages[start - 1].length;
  while (end < pages.length && size + pages[end].length <= SLICE_CHARS) size += pages[end++].length;

  const topic = (file.topics as unknown as { title: string } | null)?.title;
  const subject = (file.subjects as unknown as { name: string } | null)?.name;
  const header = [
    `Archivo: ${file.name} (${file.kind})`,
    [subject, topic].filter(Boolean).join(" · "),
    `Páginas ${start}–${end} de ${pages.length}`,
    end < pages.length ? `Para seguir, llama otra vez con desde_pagina = ${end + 1}.` : "Es el final del archivo.",
    pages.reduce((n, page) => n + page.length, 0) / pages.length < MIN_CHARS_PER_PAGE &&
      `Tiene poco texto (escaneado o casi todo fórmulas y dibujos): mira las páginas con ver_pagina (file_id ${file.id}).`,
  ].filter(Boolean);
  const body = pages.slice(start - 1, end).map((p, i) => (pages.length > 1 ? `${pageMark(start + i)}\n${p}` : p));
  return `${header.join("\n")}\n\n${body.join("\n\n")}`;
}
