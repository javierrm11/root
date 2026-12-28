import { Suspense } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { IdeasView } from "@/features/proyectos/components/ideas-view";

export const metadata = { title: "Ideas" };

export default function IdeasPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <IdeasView scope="personal" />
    </Suspense>
  );
}
