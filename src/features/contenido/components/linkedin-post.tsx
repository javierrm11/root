import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Chip } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { deleteLinkedinPost, setPostPublished } from "../linkedin-actions";
import { postWhenLabel } from "../linkedin-input";
import type { getLinkedinPosts } from "../linkedin";

type Post = Awaited<ReturnType<typeof getLinkedinPosts>>[number];

const STATE = {
  pendiente: { label: "Pendiente", tone: "content" },
  paso: { label: "Pasó el día", tone: "mut" },
  publicado: { label: "Publicado", tone: "gym" },
} as const;

/**
 * Una publicación de LinkedIn (spec 015): título, estado, cuándo publicarla, la imagen, el texto tal como se pegará y
 * los botones para copiarlo, marcarlo y borrarlo. No se edita en la app: se lo pides a Claude.
 */
export function LinkedinPostCard({ post }: { post: Post }) {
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
        <CopyButton value={post.body} label="Copiar texto" variant="primary" />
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
