// Reglas del módulo freelance, puras (se usan en servidor y en el cliente).
import { IDEA_CRITERIA, type FeatureColumn, type IdeaCriterion, type InvoiceStatus, type Scope } from "@/lib/constants";

/** La sección de la app de cada ámbito. */
export const scopeBase = (scope: Scope) => (scope === "empresa" ? "/empresa" : "/proyectos");

/** La ficha de un proyecto, dentro de su sección. */
export const projectHref = (project: { id: string; scope: Scope }) => `${scopeBase(project.scope)}/proyecto/${project.id}`;

const TOTAL_WEIGHT = IDEA_CRITERIA.reduce((total, c) => total + c.weight, 0);

/** Nota de una idea (1–10) como media ponderada de sus 7 criterios. */
export function ideaScore(values: Record<IdeaCriterion, number>) {
  const weighted = IDEA_CRITERIA.reduce((total, c) => total + values[c.key] * c.weight, 0);
  return Math.round((weighted / TOTAL_WEIGHT) * 10) / 10;
}

export const formatScore = (score: number) =>
  score.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Los criterios donde mejor puntúa la idea. */
export function strongestCriteria(values: Record<IdeaCriterion, number>, count = 2) {
  return [...IDEA_CRITERIA]
    .sort((a, b) => values[b.key] * b.weight - values[a.key] * a.weight)
    .slice(0, count)
    .map((c) => c.label.toLowerCase());
}

/** Columna siguiente de una feature (null si ya está hecha). */
export const NEXT_COLUMN: Record<FeatureColumn, FeatureColumn | null> = {
  idea: "todo",
  todo: "doing",
  doing: "done",
  done: null,
};

export const NEXT_INVOICE_STATUS: Record<InvoiceStatus, InvoiceStatus> = {
  emitida: "cobrada",
  cobrada: "vencida",
  vencida: "emitida",
};

/** Ingresos de un proyecto para el €/hora: lo facturado o, si aún no hay facturas, el presupuesto. */
export const projectIncome = (invoiced: number, budget: number | null) => (invoiced > 0 ? invoiced : Number(budget ?? 0));

// ─── Valoración de Claude (spec 001) ────────────────────────────────

/** Mensaje para pegar en Claude: le dice qué herramientas del MCP de root usar. */
export const ideaReviewPrompt = (idea: { id: string; title: string }) =>
  `Con root: valora mi idea de proyecto «${idea.title}» (idea_id ${idea.id}). Léela con ver_idea y mira proyectos_y_finanzas para ver qué proyectos y clientes tengo. Quiero un análisis con puntos fuertes, riesgos, competencia, cómo validarla y un veredicto, y tu nota del 1 al 10 en cada uno de los 7 criterios. Guárdalo con guardar_valoracion_idea.`;

type Reviewed = { title: string; description: string | null };

/** Huella de lo que Claude leyó al valorar. */
export const reviewBasis = (idea: Reviewed) => JSON.stringify([idea.title, idea.description ?? ""]);

/** ¿Han cambiado el título o la descripción desde la valoración? */
export const isReviewStale = (idea: Reviewed & { claude_review: string | null; claude_review_basis: string | null }) =>
  Boolean(idea.claude_review && idea.claude_review_basis !== reviewBasis(idea));

export const sameScores = (a: Record<IdeaCriterion, number>, b: Record<IdeaCriterion, number>) =>
  IDEA_CRITERIA.every((c) => a[c.key] === b[c.key]);
