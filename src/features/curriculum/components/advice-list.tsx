import { ActionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { Markdown } from "@/components/ui/markdown";
import { Chip, EmptyState, Row, RowList, Section } from "@/components/ui/primitives";
import { RESUME_ADVICE_KINDS } from "@/lib/constants";
import { formatShortDay, todayISO } from "@/lib/dates";
import { deleteRow } from "@/features/common/actions";
import type { getResumeScreen } from "../queries";

type Advice = Awaited<ReturnType<typeof getResumeScreen>>["advice"];

/** Lo que Claude ha ido dejando sobre el CV, de lo más nuevo a lo más antiguo, con el texto plegado. */
export function AdviceList({ advice }: { advice: Advice }) {
  return (
    <Section title="Recomendaciones">
      {advice.length ? (
        <RowList>
          {advice.map((a) => (
            <article key={a.id} className="py-1.5">
              <Row
                title={<span className="[overflow-wrap:anywhere]">{a.title}</span>}
                subtitle={
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Chip tone={RESUME_ADVICE_KINDS[a.kind].tone}>{RESUME_ADVICE_KINDS[a.kind].label}</Chip>
                    <span>{formatShortDay(todayISO(new Date(a.createdAt)))}</span>
                    {a.old && <Chip>De un CV anterior</Chip>}
                  </span>
                }
                trailing={
                  <ActionButton
                    action={deleteRow.bind(null, "resume_advice", a.id)}
                    confirm={`¿Borrar «${a.title}»?`}
                    label="Borrar recomendación"
                    className="grid size-11 shrink-0 place-items-center text-muted"
                  >
                    <Icon name="trash" size={16} />
                  </ActionButton>
                }
              />
              <details>
                <summary className="flex min-h-11 items-center text-sm font-bold text-acc">Ver la recomendación</summary>
                <Markdown className="overflow-x-auto pb-2">{a.body}</Markdown>
              </details>
            </article>
          ))}
        </RowList>
      ) : (
        <EmptyState icon="sparkles" title="Aún no hay recomendaciones">
          Pídele algo a Claude y lo que te diga quedará guardado aquí.
        </EmptyState>
      )}
    </Section>
  );
}
