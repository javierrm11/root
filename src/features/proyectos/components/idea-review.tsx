import { ActionButton } from "@/components/ui/action-button";
import { Markdown } from "@/components/ui/markdown";
import { Chip } from "@/components/ui/primitives";
import type { IdeaCriterion } from "@/lib/constants";
import { formatShortDay, todayISO } from "@/lib/dates";
import type { Idea } from "@/lib/types";
import { applyClaudeScores } from "../actions";
import { formatScore, ideaScore, isReviewStale, sameScores } from "../logic";

/** Valoración de Claude dentro de la tarjeta de una idea: nota, análisis plegado y aplicar sus notas. */
export function IdeaReview({ idea, scores }: { idea: Idea; scores: Record<IdeaCriterion, number> | null }) {
  if (!scores || !idea.claude_review || !idea.claude_review_at) return null;
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-surface-2 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <Chip tone="acc">Nota de Claude: {formatScore(ideaScore(scores))}</Chip>
        <span className="text-[13px] text-muted">{formatShortDay(todayISO(new Date(idea.claude_review_at)))}</span>
      </div>
      {isReviewStale(idea) && (
        <p className="text-[13px] font-semibold">
          Has cambiado la idea después de esta valoración; pide otra a Claude si quieres que la tenga en cuenta.
        </p>
      )}
      <details>
        <summary className="flex min-h-11 items-center text-sm font-bold text-acc">Valoración de Claude</summary>
        <Markdown className="text-sm">{idea.claude_review}</Markdown>
      </details>
      {!sameScores(idea, scores) && (
        <ActionButton
          action={applyClaudeScores.bind(null, idea.id)}
          confirm="¿Cambiar tus notas por las de Claude?"
          className="min-h-11 rounded-2xl bg-accent px-4 text-sm font-bold text-ink"
        >
          Aplicar notas de Claude
        </ActionButton>
      )}
    </div>
  );
}
