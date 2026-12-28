import { Suspense } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { IdeasView } from "@/features/proyectos/components/ideas-view";

export const metadata = { title: "Ideas de la empresa" };

export default function IdeasEmpresaPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <IdeasView scope="empresa" />
    </Suspense>
  );
}
