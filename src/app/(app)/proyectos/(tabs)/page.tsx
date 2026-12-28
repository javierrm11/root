import { Suspense } from "react";
import { Skeleton } from "@/components/ui/primitives";
import { ProjectsView } from "@/features/proyectos/components/projects-view";

export const metadata = { title: "Proyectos" };

export default function ProyectosPage() {
  return (
    <Suspense fallback={<Skeleton lines={5} />}>
      <ProjectsView scope="personal" />
    </Suspense>
  );
}
