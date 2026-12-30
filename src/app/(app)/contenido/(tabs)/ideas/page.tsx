import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { FormSheet } from "@/components/ui/form-sheet";
import { CopyButton } from "@/components/ui/copy-button";
import { Chip, EmptyState, Row, RowList, Section, Skeleton } from "@/components/ui/primitives";
import { VIDEO_FORMATS, WEEKDAYS } from "@/lib/constants";
import { formatShortDay } from "@/lib/dates";
import { deleteRow } from "@/features/common/actions";
import { ideaToVideo, saveContentIdea, setVideoDays } from "@/features/contenido/actions";
import { ContentIdeaFields, VideoDaysFields } from "@/features/contenido/components/fields";
import { VideoSlotCard } from "@/features/contenido/components/video-slot";
import { getContentIdeas } from "@/features/contenido/queries";
import { SCHEDULED_IDEAS_PROMPT } from "@/features/estudios/ask";

export const metadata = { title: "Ideas de vídeo" };

export default function ContentIdeasPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <Ideas />
    </Suspense>
  );
}

async function Ideas() {
  "use cache: private";
  screenCache();
  const { today, days, slots, bank, unused } = await getContentIdeas();

  return (
    <>
      {slots.map((slot) => (
        <VideoSlotCard key={slot.day} slot={slot} today={today} />
      ))}

      <Section
        title="Días de vídeo"
        aside={
          <FormSheet title="Días de vídeo" trigger={{ label: days.length ? "Cambiar" : "Elegir" }} action={setVideoDays}>
            <VideoDaysFields days={days} />
          </FormSheet>
        }
      >
        <p className="text-sm">{days.length ? days.map((d) => WEEKDAYS[d]).join(", ") : "Elige qué días subes vídeo y la víspera tendrás 5 ideas para elegir."}</p>
        {days.length > 0 && (
          <details className="mt-1">
            <summary className="flex min-h-11 items-center text-sm font-bold text-acc">Que Claude deje las ideas solo</summary>
            <p className="mb-3 text-sm text-muted">
              Crea en Claude una tarea programada para todos los días a las 18:00, con el conector de root activado y este mensaje. Los días que no toca, no hace nada.
            </p>
            <p className="mb-3 rounded-xl bg-surface-2 p-3 text-[13px] whitespace-pre-wrap">{SCHEDULED_IDEAS_PROMPT}</p>
            <CopyButton value={SCHEDULED_IDEAS_PROMPT} label="Copiar mensaje" />
          </details>
        )}
      </Section>

      <h2 className="mt-7 text-[17px] font-extrabold tracking-[-0.01em]">Banco de ideas</h2>
      {!bank.length && (
        <EmptyState icon="sparkles" title="Sin ideas de vídeo">
          Apunta aquí cada idea con su gancho. Cuando la vayas a hacer, pásala a guion.
        </EmptyState>
      )}

      <div className="list-grid">
        {bank.map((idea) => (
          <div key={idea.id} className="flex flex-col gap-2 py-4">
            <p className="text-[15px] font-semibold">{idea.title}</p>
            {idea.hook && <p className="text-[13px] italic">«{idea.hook}»</p>}
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="content">{VIDEO_FORMATS[idea.format].label}</Chip>
              {idea.hashtags && <Chip tone="mut">{idea.hashtags}</Chip>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
              {idea.video ? (
                <Link href={`/contenido/video/${idea.video.id}`} className="chip tone-gym">
                  En el pipeline
                </Link>
              ) : (
                <ActionButton action={ideaToVideo.bind(null, idea.id)} className="h-9 rounded-xl bg-accent px-3.5 text-sm font-semibold text-ink">
                  Pasar a guion
                </ActionButton>
              )}
              <FormSheet title="Editar idea" trigger={{ label: "Editar" }} action={saveContentIdea.bind(null, idea.id)}>
                <ContentIdeaFields idea={idea} />
              </FormSheet>
              <ActionButton action={deleteRow.bind(null, "content_ideas", idea.id)} confirm={`¿Borrar «${idea.title}»?`} className="min-h-8 text-[13px] font-semibold text-muted">
                Borrar
              </ActionButton>
            </div>
          </div>
        ))}
      </div>

      <FormSheet title="Nueva idea" trigger={{ label: "Nueva idea", icon: "plus", variant: "drop" }} action={saveContentIdea.bind(null, null)} submitLabel="Guardar">
        <ContentIdeaFields />
      </FormSheet>

      {unused.length > 0 && (
        <details className="mt-5">
          <summary className="flex min-h-11 items-center text-sm font-bold text-acc">No elegidas ({unused.length})</summary>
          <RowList>
            {unused.map((idea) => (
              <Row
                key={idea.id}
                title={idea.title}
                subtitle={`${VIDEO_FORMATS[idea.format].label} · propuesta para el ${formatShortDay(idea.proposed_for!)}`}
                trailing={
                  <span className="flex shrink-0 items-center gap-3">
                    <ActionButton action={ideaToVideo.bind(null, idea.id)} className="min-h-11 text-[13px] font-bold text-acc">
                      Pasar a guion
                    </ActionButton>
                    <ActionButton action={deleteRow.bind(null, "content_ideas", idea.id)} confirm={`¿Borrar «${idea.title}»?`} className="min-h-11 text-[13px] font-semibold text-muted">
                      Borrar
                    </ActionButton>
                  </span>
                }
              />
            ))}
          </RowList>
        </details>
      )}
    </>
  );
}
