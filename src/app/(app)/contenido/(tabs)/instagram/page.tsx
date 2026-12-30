import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { AskClaude } from "@/features/estudios/components/ask-claude";
import { InstagramPostCard } from "@/features/contenido/components/instagram-post";
import { getInstagramPosts } from "@/features/contenido/instagram";
import { scheduleInstagramPosts } from "@/features/contenido/instagram-actions";
import { getInstagramAccount } from "@/features/contenido/instagram-publish";
import { bulkSchedule } from "@/features/contenido/linkedin-publish-logic";
import { screenCache } from "@/lib/cache";
import { formatShortDay } from "@/lib/dates";

export const metadata = { title: "Instagram" };
// «Publicar ahora» espera a que Instagram prepare las imágenes.
export const maxDuration = 300;

export default function InstagramPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <Posts />
    </Suspense>
  );
}

async function Posts() {
  "use cache: private";
  screenCache();
  const [posts, account] = await Promise.all([getInstagramPosts(), getInstagramAccount()]);
  const connected = Boolean(account && !account.expired);
  const { ready } = bulkSchedule(posts, account?.expiresAt ?? null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <AskClaude kind="instagram_posts" context={{}} label="Pedir posts a Claude" variant={posts.length ? "outline" : "primary"} />
        {connected && ready.length > 1 && (
          <ActionButton
            action={scheduleInstagramPosts.bind(null, ready.map((p) => p.id))}
            confirm={`¿Programar ${ready.length} publicaciones, del ${formatShortDay(ready[0].publish_date)} al ${formatShortDay(ready.at(-1)!.publish_date)}? Cada una saldrá sola en Instagram, su día y a su hora.`}
            className={buttonClass({ variant: "primary" })}
          >
            Programar todas ({ready.length})
          </ActionButton>
        )}
      </div>
      {!connected && (
        <Link href="/ajustes" className="flex min-h-11 items-center text-[13px] font-semibold text-acc">
          {account ? "Vuelve a conectar Instagram en Ajustes para programar" : "Conecta Instagram en Ajustes para programar"}
        </Link>
      )}
      {posts.length ? (
        <ul className="flex flex-col gap-3">
          {posts.map((post) => (
            <InstagramPostCard key={post.id} post={post} connected={connected} />
          ))}
        </ul>
      ) : (
        <EmptyState icon="sparkles" title="Sin publicaciones">
          Claude escribe aquí posts para conseguir clientes, con sus imágenes y el texto listos. Revísalos antes de programarlos.
        </EmptyState>
      )}
    </div>
  );
}
