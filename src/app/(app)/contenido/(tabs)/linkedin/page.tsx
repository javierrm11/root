import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { LinkedinPostCard } from "@/features/contenido/components/linkedin-post";
import { getLinkedinPosts } from "@/features/contenido/linkedin";
import { schedulePosts } from "@/features/contenido/linkedin-actions";
import { getLinkedinAccount } from "@/features/contenido/linkedin-publish";
import { bulkSchedule } from "@/features/contenido/linkedin-publish-logic";
import { screenCache } from "@/lib/cache";
import { formatShortDay } from "@/lib/dates";
import { plural } from "@/lib/format";

export const metadata = { title: "LinkedIn" };

export default function LinkedinPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <Posts />
    </Suspense>
  );
}

async function Posts() {
  "use cache: private";
  screenCache();
  const [posts, account] = await Promise.all([getLinkedinPosts(), getLinkedinAccount()]);
  const connected = Boolean(account && !account.expired);

  if (!posts.length) {
    return (
      <EmptyState icon="sparkles" title="Sin publicaciones">
        Aún no hay publicaciones de LinkedIn. Claude las deja aquí cuando le pides un post o cuando de lo que habláis sale uno bueno.
      </EmptyState>
    );
  }

  const { ready, left } = bulkSchedule(posts, account?.expiresAt ?? null);

  return (
    <div className="flex flex-col gap-3">
      {!connected && (
        <Link href="/ajustes" className="flex min-h-11 items-center text-[13px] font-semibold text-acc">
          {account ? "Vuelve a conectar LinkedIn en Ajustes para programar" : "Conecta LinkedIn en Ajustes para programar"}
        </Link>
      )}
      {connected && ready.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <ActionButton
            action={schedulePosts.bind(null, ready.map((p) => p.id))}
            confirm={`¿Programar ${ready.length} publicaciones, del ${formatShortDay(ready[0].publish_date)} al ${formatShortDay(ready.at(-1)!.publish_date)}? Cada una saldrá sola en LinkedIn, su día y a su hora.`}
            className={buttonClass({ variant: "primary" })}
          >
            Programar todas ({ready.length})
          </ActionButton>
          {left > 0 && (
            <p className="text-xs text-muted">{plural(left, "queda", "quedan")} fuera: tu permiso de LinkedIn caduca antes. Vuelve a conectar en Ajustes.</p>
          )}
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {posts.map((post) => (
          <LinkedinPostCard key={post.id} post={post} connected={connected} />
        ))}
      </ul>
    </div>
  );
}
