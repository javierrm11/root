import Link from "next/link";
import { InlineAdd } from "@/components/ui/inline-add";
import { cn } from "@/lib/cn";
import { EXERCISE_STATUS } from "@/lib/constants";
import type { ClaudeRequest, ExerciseType } from "@/lib/types";
import { addExerciseType } from "../actions";
import { AskClaude } from "./ask-claude";

/** Detalle bajo el nombre de un tipo: cuántos hay en el boletín, cuáles y si tiene guía. */
export const exerciseTypeMeta = (t: ExerciseType) =>
  [t.count !== null ? `${t.count} en el boletín` : null, t.examples, t.guide ? "con guía" : null].filter(Boolean).join(" · ");

/**
 * Tipos de ejercicio de un tema (método de estudio): los separa Claude leyendo el boletín
 * y cada uno lleva a su guía y sus tandas de práctica.
 */
export function ExerciseTypes({
  topic,
  subjectName,
  requests,
}: {
  topic: { id: string; title: string; exerciseTypes: ExerciseType[] };
  subjectName: string;
  requests: ClaudeRequest[];
}) {
  const types = topic.exerciseTypes;

  return (
    <div className="flex flex-col">
      {types.length > 0 ? (
        types.map((t) => (
          <Link
            key={t.id}
            href={`/estudios/ejercicio/${t.id}`}
            prefetch
            title={exerciseTypeMeta(t)}
            className="flex min-h-14 items-center justify-between gap-3 border-b border-line py-2"
          >
            <span className="min-w-0 text-[15px] font-semibold text-fg">{t.name}</span>
            <span className={cn("text-xs font-bold whitespace-nowrap text-[var(--c)]", `tone-${EXERCISE_STATUS[t.status].tone}`)}>
              {EXERCISE_STATUS[t.status].label}
            </span>
          </Link>
        ))
      ) : (
        <p className="py-3 text-sm text-muted">
          Pídele a Claude que lea el boletín y separe los ejercicios por tipos: luego cada tipo tiene su guía y sus tandas.
        </p>
      )}

      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4">
        <AskClaude
          kind="types"
          context={{ subject: subjectName, topic: topic.title, topicId: topic.id }}
          label={types.length ? "Pedir más a Claude" : "Pedir a Claude"}
          variant="action"
          saved={requests}
        />
        <details className="open:w-full">
          <summary className="flex min-h-9 items-center justify-end text-[13px] font-semibold text-muted">Añadir tipo a mano</summary>
          <InlineAdd action={addExerciseType.bind(null, topic.id)} name="name" placeholder="Añadir tipo a mano…" />
        </details>
      </div>
    </div>
  );
}
