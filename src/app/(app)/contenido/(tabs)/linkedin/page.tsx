import { Suspense } from "react";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { LinkedinPostCard } from "@/features/contenido/components/linkedin-post";
import { getLinkedinPosts } from "@/features/contenido/linkedin";
import { screenCache } from "@/lib/cache";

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
  const posts = await getLinkedinPosts();

  if (!posts.length) {
    return (
      <EmptyState icon="sparkles" title="Sin publicaciones">
        Aún no hay publicaciones de LinkedIn. Claude las deja aquí cuando le pides un post o cuando de lo que habláis sale uno bueno.
      </EmptyState>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {posts.map((post) => (
        <LinkedinPostCard key={post.id} post={post} />
      ))}
    </ul>
  );
}
