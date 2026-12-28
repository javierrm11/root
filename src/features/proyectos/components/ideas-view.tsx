import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { ActionButton } from "@/components/ui/action-button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormSheet } from "@/components/ui/form-sheet";
import { Icon } from "@/components/ui/icon";
import { Chip, EmptyState, ProgressBar } from "@/components/ui/primitives";
import { IDEA_CRITERIA, SCOPES, type Scope } from "@/lib/constants";
import { deleteRow } from "@/features/common/actions";
import { convertIdea, saveIdea, setIdeaScope } from "../actions";
import { formatScore, ideaReviewPrompt, projectHref, strongestCriteria } from "../logic";
import { parseClaudeScores } from "../review";
import { getIdeas } from "../queries";
import { IdeaFields } from "./idea-fields";
import { IdeaReview } from "./idea-review";

/** El banco de ideas de una sección: lo comparten Proyectos (personal) y Empresa. */
export async function IdeasView({ scope }: { scope: Scope }) {
  "use cache: private";
  screenCache();
  const ideas = await getIdeas(scope);
  const other: Scope = scope === "empresa" ? "personal" : "empresa";

  return (
    <>
      <p className="mb-2 text-[13px] text-muted">Ordenadas por nota · 7 criterios ponderados</p>
      {!ideas.length && (
        <EmptyState icon="sparkles" title="Tu banco de ideas está vacío">
          {scope === "empresa"
            ? "Apunta lo que la empresa podría vender y puntúalo: la mejor sube arriba sola."
            : "Apunta cada idea de proyecto y puntúala: la mejor sube arriba sola."}
        </EmptyState>
      )}

      <div className="border-b border-line">
        {ideas.map((idea, index) => {
          const claude = parseClaudeScores(idea.claude_scores);
          return (
            <details key={idea.id} className="group border-t border-line first:border-t-0">
              <summary className="flex min-h-16 items-center gap-3 py-3">
                <span className="w-5 shrink-0 font-mono text-[13px] text-muted">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{idea.title}</span>
                  <span className="block text-[13px] text-muted">Fuerte en: {strongestCriteria(idea).join(" y ")}</span>
                </span>
                <span className="font-mono text-[22px] leading-none font-bold text-acc">{formatScore(idea.score)}</span>
              </summary>
              <div className="flex flex-col gap-2.5 pb-4">
                {idea.description && <p className="text-sm text-muted">{idea.description}</p>}
                {IDEA_CRITERIA.map((c) => (
                  <div key={c.key} className="grid grid-cols-[minmax(0,1fr)_96px_22px] items-center gap-2.5">
                    <span>
                      <span className="block text-sm font-semibold">{c.label}</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        {c.weight === 3 ? "Peso alto" : "Peso medio"}
                        {claude && <ClaudeScore value={claude[c.key]} />}
                      </span>
                    </span>
                    <ProgressBar value={idea[c.key] * 10} />
                    <span className="font-mono text-[13px] text-muted">{idea[c.key]}</span>
                  </div>
                ))}
                <IdeaReview idea={idea} scores={claude} />
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  {idea.project_id ? (
                    <Link href={projectHref({ id: idea.project_id, scope: idea.scope })} className="inline-flex items-center gap-1 text-[13px] font-semibold text-acc">
                      Ver proyecto <Icon name="chevron-right" size={14} />
                    </Link>
                  ) : (
                    <ActionButton action={convertIdea.bind(null, idea.id)} className="h-9 rounded-xl bg-accent px-3.5 text-sm font-semibold text-ink">
                      Convertir en proyecto
                    </ActionButton>
                  )}
                  <CopyButton value={ideaReviewPrompt(idea)} label={claude ? "Pedir otra valoración" : "Pedir a Claude"} />
                  <ActionButton action={setIdeaScope.bind(null, idea.id, other)} className="min-h-8 text-[13px] font-semibold text-acc">
                    Pasar a {SCOPES[other].label}
                  </ActionButton>
                  <FormSheet title="Editar idea" trigger={{ label: "Editar" }} action={saveIdea.bind(null, idea.id)}>
                    <IdeaFields idea={idea} />
                  </FormSheet>
                  <ActionButton action={deleteRow.bind(null, "ideas", idea.id)} confirm={`¿Borrar «${idea.title}»?`} className="min-h-8 text-[13px] font-semibold text-muted">
                    Borrar
                  </ActionButton>
                </div>
              </div>
            </details>
          );
        })}
      </div>

      <FormSheet title="Nueva idea" trigger={{ label: "Nueva idea", icon: "plus", variant: "drop" }} action={saveIdea.bind(null, null)} submitLabel="Guardar idea">
        <IdeaFields scope={scope} />
      </FormSheet>
    </>
  );
}

/** La nota de Claude de un criterio, junto a la del usuario. */
function ClaudeScore({ value }: { value: number }) {
  return (
    <Chip tone="acc">
      <span aria-hidden>Claude {value}</span>
      <span className="sr-only">Nota de Claude: {value}</span>
    </Chip>
  );
}
