import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Chip } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { deleteLinkedinPost, publishNow, schedulePost, setPostPublished, unschedulePost } from "../linkedin-actions";
import { postWhenLabel } from "../linkedin-input";
import type { LinkedinPostView } from "../linkedin";

export const STATE = {
  pendiente: { label: "Pendiente", tone: "content" },
  paso: { label: "Pasó el día", tone: "mut" },
  programado: { label: "Programado", tone: "acc" },
  publicando: { label: "Publicando", tone: "acc" },
  fallo: { label: "No se publicó", tone: "mut" },
  publicado: { label: "Publicado", tone: "gym" },
} as const;

/**
 * Una publicación de LinkedIn (spec 015): título, estado, cuándo publicarla, la imagen, el texto tal como se pegará y
 * los botones para programarlo, copiarlo, marcarlo y borrarlo. No se edita en la app: se lo pides a Claude.
 * `connected`: hay un permiso de LinkedIn en vigor (spec 023); sin él no hay botones de publicar.
 */
export function LinkedinPostCard({ post, connected }: { post: LinkedinPostView; connected: boolean }) {
  const published = post.state === "publicado";
  const state = STATE[post.state];

  return (
    <li className="flex flex-col gap-3 rounded-[22px] bg-surface p-4 shadow-[var(--shadow)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[15px] leading-snug font-extrabold break-words">{post.title}</h3>
        <Chip tone={state.tone}>{state.label}</Chip>
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold">{postWhenLabel(post.publish_date, post.publish_time)}</p>
        {post.reason && <p className="text-xs text-muted">{post.reason}</p>}
        {post.failure && <p className="text-xs font-semibold">{post.failure}</p>}
      </div>

      {post.imageUrl && (
        <div className="flex flex-col gap-1">
          {/* URL firmada que cambia cada hora: <img> normal, no next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt={post.image_alt ?? ""} loading="lazy" className="w-full rounded-2xl border border-line" />
          <a href={post.imageUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] font-semibold text-acc">
            Abrir imagen
          </a>
        </div>
      )}

      <div className="rounded-2xl bg-surface-2 p-3.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap">{post.body}</div>

      <div className="flex flex-wrap items-center gap-2">
        {connected && post.action === "programar" && (
          <ActionButton action={schedulePost.bind(null, post.id)} className={cn(buttonClass({ variant: "primary" }))}>
            Programar
          </ActionButton>
        )}
        {connected && post.action === "publicar" && (
          <ActionButton action={publishNow.bind(null, post.id)} confirm={`¿Publicar «${post.title}» ahora en LinkedIn?`} className={cn(buttonClass({ variant: "primary" }))}>
            Publicar ahora
          </ActionButton>
        )}
        {post.action === "desprogramar" && (
          <ActionButton action={unschedulePost.bind(null, post.id)} className={cn(buttonClass({ variant: "outline" }))}>
            Quitar programación
          </ActionButton>
        )}
        {published && post.linkedin_urn && (
          <a
            href={`https://www.linkedin.com/feed/update/${encodeURIComponent(post.linkedin_urn)}/`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center px-2 text-[13px] font-semibold text-acc"
          >
            Ver en LinkedIn
          </a>
        )}
        <CopyButton value={post.body} label="Copiar texto" variant={connected && !published ? "outline" : "primary"} />
        <ActionButton action={setPostPublished.bind(null, post.id, !published)} className={cn(buttonClass({ variant: "outline" }))}>
          {published ? "Marcar como pendiente" : "Marcar como publicado"}
        </ActionButton>
        <ActionButton
          action={deleteLinkedinPost.bind(null, post.id)}
          confirm={`¿Borrar «${post.title}»?`}
          className="flex min-h-11 items-center px-2 text-[13px] font-semibold text-muted"
        >
          Borrar
        </ActionButton>
      </div>
    </li>
  );
}
