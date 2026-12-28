"use server";

import { redirect } from "next/navigation";
import { invalid, mutate, upsert } from "@/lib/actions";
import {
  EXPENSE_CATEGORIES,
  FEATURE_COLUMNS,
  IDEA_CRITERIA,
  INVOICE_STATUS,
  LEVELS,
  PROJECT_STATUS,
  SCOPES,
  keysOf,
  type FeatureColumn,
  type InvoiceStatus,
  type Scope,
} from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { coverFields, list, oneOf, optInt, optNumber, optText, text, uploadedFile } from "@/lib/form";
import { removeRowFile } from "@/lib/storage";
import { NEXT_INVOICE_STATUS, projectHref, reviewBasis, scopeBase } from "./logic";
import type { z } from "zod";
import { IdeaInput, IdeaReviewText, IdeaScoresInput, parseClaudeScores } from "./review";

// ─── Clientes ───────────────────────────────────────────────────────
export async function saveClient(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const name = text(fd, "name");
    if (!name) return invalid("Ponle un nombre al cliente");
    return upsert(supabase, "clients", id, {
      name,
      contact_name: optText(fd, "contact_name"),
      contact: optText(fd, "contact"),
      last_contact: optText(fd, "last_contact"),
      notes: optText(fd, "notes"),
    });
  });
}

// ─── Proyectos ──────────────────────────────────────────────────────
/** El ámbito elegido en el formulario; si no viene, se deja como está (y al crear, personal). */
const scopeField = (fd: FormData) => (fd.has("scope") ? { scope: oneOf(fd, "scope", keysOf(SCOPES), "personal") } : {});
export async function saveProject(id: string | null, fd: FormData) {
  return mutate(async ({ supabase, userId }) => {
    const name = text(fd, "name");
    if (!name) return invalid("Ponle un nombre al proyecto");
    const cover = uploadedFile(fd, userId);
    if (id && cover) await removeRowFile(supabase, "projects", id, "cover_path");
    // El formulario personal no trae cliente ni presupuesto: entonces no se tocan.
    const clientId = optText(fd, "client_id");
    return upsert(supabase, "projects", id, {
      name,
      ...(fd.has("client_id") && { client_id: clientId }),
      ...scopeField(fd),
      // Un proyecto con cliente es siempre de la empresa.
      ...(clientId && { scope: "empresa" }),
      status: oneOf(fd, "status", keysOf(PROJECT_STATUS), "en_curso"),
      description: optText(fd, "description"),
      ...(fd.has("budget") && { budget: optNumber(fd, "budget") }),
      start_date: optText(fd, "start_date"),
      end_date: optText(fd, "end_date"),
      tech: list(fd, "tech"),
      website: optText(fd, "website"),
      repo_url: optText(fd, "repo_url"),
      ...coverFields(fd),
      ...(cover && { cover_path: cover.path }),
    });
  });
}

export async function deleteProject(id: string) {
  let base = "/proyectos";
  const result = await mutate(async ({ supabase }) => {
    const { data } = await supabase.from("projects").select("scope").eq("id", id).maybeSingle();
    if (data) base = scopeBase(data.scope);
    await removeRowFile(supabase, "projects", id, "cover_path");
    return supabase.from("projects").delete().eq("id", id);
  });
  if (result?.error) return result;
  redirect(base);
}

// ─── Features ───────────────────────────────────────────────────────
export async function addFeature(projectId: string, fd: FormData) {
  return mutate(async ({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe la feature");
    const { count } = await supabase.from("project_features").select("id", { count: "exact", head: true }).eq("project_id", projectId);
    return supabase.from("project_features").insert({
      project_id: projectId,
      title,
      col: oneOf(fd, "col", keysOf(FEATURE_COLUMNS), "todo"),
      impact: oneOf(fd, "impact", keysOf(LEVELS), "medio"),
      effort: oneOf(fd, "effort", keysOf(LEVELS), "medio"),
      position: count ?? 0,
    });
  });
}

export async function moveFeature(id: string, col: FeatureColumn) {
  return mutate(({ supabase }) => supabase.from("project_features").update({ col }).eq("id", id));
}

// ─── Horas (apuntadas a mano) ───────────────────────────────────────
export async function logHours(fd: FormData) {
  return mutate(({ supabase }) => {
    const projectId = text(fd, "project_id");
    const hours = optNumber(fd, "hours");
    if (!projectId || !hours || hours <= 0 || hours > 24) return invalid("Elige proyecto y unas horas entre 0 y 24");
    return supabase.from("time_entries").insert({ project_id: projectId, hours, day: text(fd, "day") || todayISO(), note: optText(fd, "note") });
  });
}

// ─── Ideas ──────────────────────────────────────────────────────────
export async function saveIdea(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const title = text(fd, "title");
    if (!title) return invalid("Escribe la idea");
    const scores = Object.fromEntries(IDEA_CRITERIA.map((c) => [c.key, Math.min(10, Math.max(1, optInt(fd, c.key) ?? 5))]));
    return upsert(supabase, "ideas", id, { title, description: optText(fd, "description"), ...scopeField(fd), ...scores });
  });
}

/** Crea una idea (la usa Claude por MCP). Devuelve su id, para poder valorarla después. */
export async function createIdea(input: z.input<typeof IdeaInput>) {
  let id = "";
  const result = await mutate(async ({ supabase }) => {
    const parsed = IdeaInput.safeParse(input);
    if (!parsed.success) return invalid("La idea no es válida");
    const { titulo, descripcion, notas, ambito } = parsed.data;
    const scores = notas ?? Object.fromEntries(IDEA_CRITERIA.map((c) => [c.key, 5]));
    const { data, error } = await supabase
      .from("ideas")
      .insert({ title: titulo, description: descripcion || null, scope: ambito ?? "personal", ...scores })
      .select("id")
      .single();
    if (error) return { error };
    id = data.id;
  });
  return result ?? { id };
}

const IDEA_NOT_FOUND = "Idea no encontrada";

/** Guarda la valoración de Claude (sustituye la anterior). No toca las notas del usuario. */
export async function saveIdeaReview(ideaId: string, review: string, scores: Record<string, number>) {
  return mutate(async ({ supabase }) => {
    // Se valida otra vez: una Server Action se puede llamar desde el navegador.
    const text = IdeaReviewText.safeParse(review);
    const notes = IdeaScoresInput.safeParse(scores);
    if (!text.success || !notes.success) return invalid("La valoración no es válida");
    const { data: idea, error } = await supabase.from("ideas").select("title, description").eq("id", ideaId).maybeSingle();
    if (error) return { error };
    if (!idea) return invalid(IDEA_NOT_FOUND);
    return supabase
      .from("ideas")
      .update({
        claude_review: text.data,
        claude_scores: notes.data,
        claude_review_at: new Date().toISOString(),
        claude_review_basis: reviewBasis(idea),
      })
      .eq("id", ideaId);
  });
}

/** Copia las notas de Claude a los criterios de la idea. */
export async function applyClaudeScores(ideaId: string) {
  return mutate(async ({ supabase }) => {
    const { data: idea, error } = await supabase.from("ideas").select("claude_scores").eq("id", ideaId).maybeSingle();
    if (error) return { error };
    if (!idea) return invalid(IDEA_NOT_FOUND);
    const scores = parseClaudeScores(idea.claude_scores);
    if (!scores) return invalid("Esta idea no tiene notas de Claude");
    return supabase.from("ideas").update(scores).eq("id", ideaId);
  });
}

/** Mueve una idea (y el proyecto que salió de ella) entre Personal y Empresa. */
export async function setIdeaScope(id: string, scope: Scope) {
  return mutate(async ({ supabase }) => {
    if (!keysOf(SCOPES).includes(scope)) return invalid("Ámbito no válido");
    const { data: idea, error } = await supabase.from("ideas").update({ scope }).eq("id", id).select("project_id").maybeSingle();
    if (error) return { error };
    if (!idea) return invalid(IDEA_NOT_FOUND);
    if (!idea.project_id) return;
    const move = supabase.from("projects").update({ scope }).eq("id", idea.project_id);
    // Un proyecto con cliente se queda en Empresa aunque la idea vuelva a Personal.
    return scope === "personal" ? move.is("client_id", null) : move;
  });
}

/** Crea un proyecto propio a partir de una idea, en su mismo ámbito, y abre su ficha. */
export async function convertIdea(id: string) {
  let project: { id: string; scope: Scope } | null = null;
  const result = await mutate(async ({ supabase }) => {
    const { data: idea, error } = await supabase.from("ideas").select("title, description, scope").eq("id", id).single();
    if (error) return { error };
    const { data: created, error: insertError } = await supabase
      .from("projects")
      .insert({ name: idea.title, description: idea.description, status: "propuesta", scope: idea.scope })
      .select("id")
      .single();
    if (insertError) return { error: insertError };
    project = { id: created.id, scope: idea.scope };
    return supabase.from("ideas").update({ project_id: created.id }).eq("id", id);
  });
  if (result?.error || !project) return result;
  redirect(projectHref(project));
}

// ─── Facturas (solo se registran) ───────────────────────────────────
export async function saveInvoice(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const amount = optNumber(fd, "amount");
    if (amount === null || amount < 0) return invalid("Pon el importe");
    const status = oneOf(fd, "status", keysOf(INVOICE_STATUS), "emitida");
    return upsert(supabase, "invoices", id, {
      amount,
      status,
      number: optText(fd, "number"),
      concept: optText(fd, "concept"),
      client_id: optText(fd, "client_id"),
      project_id: optText(fd, "project_id"),
      issue_date: text(fd, "issue_date") || todayISO(),
      due_date: optText(fd, "due_date"),
      paid_date: status === "cobrada" ? optText(fd, "paid_date") || todayISO() : null,
    });
  });
}

export async function cycleInvoiceStatus(id: string, current: InvoiceStatus) {
  const status = NEXT_INVOICE_STATUS[current];
  return mutate(({ supabase }) =>
    supabase.from("invoices").update({ status, paid_date: status === "cobrada" ? todayISO() : null }).eq("id", id),
  );
}

// ─── Gastos ─────────────────────────────────────────────────────────
export async function saveExpense(id: string | null, fd: FormData) {
  return mutate(({ supabase }) => {
    const concept = text(fd, "concept");
    const amount = optNumber(fd, "amount");
    if (!concept || amount === null) return invalid("Pon concepto e importe");
    return upsert(supabase, "expenses", id, {
      concept,
      amount,
      day: text(fd, "day") || todayISO(),
      category: oneOf(fd, "category", keysOf(EXPENSE_CATEGORIES), "otro"),
    });
  });
}
