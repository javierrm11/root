import { CopyButton } from "@/components/ui/copy-button";
import { Chip, Section } from "@/components/ui/primitives";
import { VIDEO_SHOTS } from "@/lib/constants";
import type { Video } from "@/lib/types";
import { captionText } from "../tiktok-input";
import { timedScenes } from "../tiktok-logic";

/** Guion por partes (spec 025): en cada una, lo que dices, lo que se ve y lo que se pone encima. */
export function VideoScript({ video }: { video: Video }) {
  const scenes = timedScenes(video.scenes ?? []);
  return (
    <>
      {video.prep.length > 0 && (
        <Section title="Antes de grabar">
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-snug marker:text-muted">
            {video.prep.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Guion" aside={<span className="text-[13px] font-semibold text-muted">{scenes.length} partes · {scenes.at(-1)?.to ?? 0} s</span>}>
        <ol className="divide-y divide-line">
          {scenes.map((scene, i) => {
            const shot = VIDEO_SHOTS[scene.shot];
            return (
              <li key={i} className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] leading-snug font-extrabold">
                      {i + 1}. {scene.title}
                    </h3>
                    <p className="text-[13px] text-muted">
                      Del segundo {scene.from} al {scene.to}
                    </p>
                  </div>
                  <Chip tone={shot.tone}>{shot.label}</Chip>
                </div>
                {scene.say && (
                  <div>
                    <p className="text-[13px] font-semibold text-muted">Dices</p>
                    <p className="mt-0.5 text-[18px] leading-relaxed font-medium break-words whitespace-pre-line">{scene.say}</p>
                  </div>
                )}
                <div>
                  <p className="text-[13px] font-semibold text-muted">Se ve</p>
                  <p className="mt-0.5 text-[15px] leading-relaxed break-words whitespace-pre-line">{scene.visual}</p>
                </div>
                {scene.text && (
                  <div>
                    <p className="text-[13px] font-semibold text-muted">Texto en pantalla</p>
                    <p className="mt-1 inline-block rounded-lg bg-surface-2 px-2.5 py-1.5 text-[15px] font-bold break-words">{scene.text}</p>
                  </div>
                )}
                {scene.tip && <p className="text-[13px] leading-snug text-muted">Consejo: {scene.tip}</p>}
              </li>
            );
          })}
        </ol>
      </Section>
    </>
  );
}

/** La descripción con sus 5 hashtags, lista para pegar en TikTok. */
export function VideoCaption({ video }: { video: Video }) {
  const text = captionText(video.caption, video.hashtags);
  return (
    <Section title="Descripción para TikTok" aside={<CopyButton value={text} />}>
      <p className="text-[15px] leading-relaxed break-words whitespace-pre-line">{video.caption}</p>
      {video.hashtags && <p className="mt-3 text-[15px] font-semibold break-words text-acc">{video.hashtags}</p>}
    </Section>
  );
}
