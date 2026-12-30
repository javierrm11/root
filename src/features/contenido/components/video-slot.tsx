import { ActionButton } from "@/components/ui/action-button";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Chip, Section } from "@/components/ui/primitives";
import { VIDEO_FORMATS, VIDEO_STAGES } from "@/lib/constants";
import { capitalize } from "@/lib/dates";
import { AskClaude } from "@/features/estudios/components/ask-claude";
import { chooseVideoIdea, unchooseVideo } from "../actions";
import { slotDayLabel, type VideoSlot } from "../tiktok-logic";

/** El vídeo de un día (spec 025): sus 5 ideas para elegir una o, ya elegida, lo que falta para grabarlo. */
export function VideoSlotCard({ slot, today }: { slot: VideoSlot; today: string }) {
  const { video, ideas } = slot;
  const when = slotDayLabel(slot.day, today);

  if (video) {
    const canUndo = video.idea_id && (video.stage === "guion" || video.stage === "grabar");
    return (
      <Section title={`Vídeo de ${when}`} aside={<Chip tone={VIDEO_STAGES[video.stage].tone}>{VIDEO_STAGES[video.stage].label}</Chip>}>
        <p className="text-[15px] font-semibold">{video.title}</p>
        <p className="mt-0.5 text-[13px] text-muted">{slot.state === "sin_guion" ? "Falta el guion: pídeselo a Claude." : "Ya tienes el guion."}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <ButtonLink href={`/contenido/video/${video.id}`} prefetch>
            {slot.state === "sin_guion" ? "Pedir el guion" : "Ver el guion"}
          </ButtonLink>
          {canUndo && (
            <ActionButton
              action={unchooseVideo.bind(null, video.id)}
              confirm={`¿Elegir otra idea? Se borra «${video.title}»${slot.state === "listo" ? " con su guion" : ""}.`}
              className="min-h-11 text-[13px] font-semibold text-muted"
            >
              Elegir otra idea
            </ActionButton>
          )}
        </div>
      </Section>
    );
  }

  const ask = (
    <AskClaude
      kind="video_ideas"
      context={{ videoDay: slot.day, hasIdeas: ideas.length > 0 }}
      label={ideas.length ? "Pedir otras 5" : "Pedir 5 ideas a Claude"}
    />
  );
  return (
    <Section title={ideas.length ? `Elige el vídeo de ${when}` : `${capitalize(when)} toca vídeo`}>
      {!ideas.length && <p className="mb-3 text-sm text-muted">Aún no hay ideas para ese día.</p>}
      <ol className="divide-y divide-line">
        {ideas.map((idea) => (
          <li key={idea.id} className="flex flex-col gap-2 py-4 first:pt-1">
            <p className="text-[15px] leading-snug font-extrabold">{idea.title}</p>
            {idea.hook && <p className="text-[15px] leading-snug">«{idea.hook}»</p>}
            {idea.reason && <p className="text-[13px] text-muted">{idea.reason}</p>}
            <div className="flex items-center justify-between gap-3">
              <Chip tone="content">{VIDEO_FORMATS[idea.format].label}</Chip>
              <ActionButton action={chooseVideoIdea.bind(null, idea.id)} label={`Elegir «${idea.title}»`} className={buttonClass()}>
                Elegir
              </ActionButton>
            </div>
          </li>
        ))}
      </ol>
      {ask}
    </Section>
  );
}
