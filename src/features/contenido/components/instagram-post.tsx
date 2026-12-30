import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Chip } from "@/components/ui/primitives";
import { INSTAGRAM_SERVICES } from "@/lib/constants";
import { AskClaude } from "@/features/estudios/components/ask-claude";
import type { InstagramPostView } from "../instagram";
import { deleteInstagramPost, publishInstagramNow, scheduleInstagramPost, setInstagramPublished, unscheduleInstagramPost } from "../instagram-actions";
import { postWhenLabel } from "../linkedin-input";
import { STATE } from "./linkedin-post";

const quiet = "flex min-h-11 items-center px-2 text-[13px] font-semibold text-muted";

/**
 * Una publicación de Instagram (spec 026): las imágenes tal como saldrán, el texto y los botones para programarla.
 * No se edita en la app: se lo pides a Claude. `connected`: hay un permiso de Instagram en vigor.
 */
export function InstagramPostCard({ post, connected }: { post: InstagramPostView; connected: boolean }) {
  const published = post.state === "publicado";
  const state = STATE[post.state];
  const service = INSTAGRAM_SERVICES[post.service] ?? INSTAGRAM_SERVICES.general;

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-[22px] bg-surface p-4 shadow-[var(--shadow)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[15px] leading-snug font-extrabold break-words">{post.title}</h3>
        <Chip tone={state.tone}>{state.label}</Chip>
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold">
          {postWhenLabel(post.publish_date, post.publish_time)} · {service.label}
        </p>
        {post.reason && <p className="text-xs text-muted">{post.reason}</p>}
        {post.failure && <p className="text-xs font-semibold">{post.failure}</p>}
      </div>

      {post.images.length > 0 && (
        <ul aria-label={`Imágenes de «${post.title}»`} className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4">
          {post.images.map((image, i) => (
            <li key={image.url} className={post.images.length > 1 ? "w-[82%] max-w-80 shrink-0 snap-start" : "w-full max-w-md"}>
              <a href={image.url} target="_blank" rel="noreferrer" aria-label={`Abrir la imagen ${i + 1} de ${post.images.length}`}>
                {/* URL firmada que cambia cada hora: <img> normal, no next/image. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={image.alt} loading="lazy" width={1080} height={1350} className="h-auto w-full rounded-2xl border border-line" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-2xl bg-surface-2 p-3.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap">{post.body}</div>

      <div className="flex flex-wrap items-center gap-2">
        {connected && post.action === "programar" && (
          <ActionButton action={scheduleInstagramPost.bind(null, post.id)} className={buttonClass({ variant: "primary" })}>
            Programar
          </ActionButton>
        )}
        {connected && post.action === "publicar" && (
          <ActionButton action={publishInstagramNow.bind(null, post.id)} confirm={`¿Publicar «${post.title}» ahora en Instagram?`} className={buttonClass({ variant: "primary" })}>
            Publicar ahora
          </ActionButton>
        )}
        {post.action === "desprogramar" && (
          <ActionButton action={unscheduleInstagramPost.bind(null, post.id)} className={buttonClass({ variant: "outline" })}>
            Quitar programación
          </ActionButton>
        )}
        {published && post.permalink && (
          <a href={post.permalink} target="_blank" rel="noreferrer" className="flex min-h-11 items-center px-2 text-[13px] font-semibold text-acc">
            Ver en Instagram
          </a>
        )}
        <CopyButton value={post.body} label="Copiar texto" variant={connected || published ? "outline" : "primary"} />
        {!published && <AskClaude kind="instagram_edit" context={{ postId: post.id, postTitle: post.title }} label="Pedir cambios" variant="outline" />}
        <ActionButton action={setInstagramPublished.bind(null, post.id, !published)} className={quiet}>
          {published ? "Marcar como pendiente" : "Marcar como publicado"}
        </ActionButton>
        <ActionButton action={deleteInstagramPost.bind(null, post.id)} confirm={`¿Borrar «${post.title}»?`} className={quiet}>
          Borrar
        </ActionButton>
      </div>
    </li>
  );
}
