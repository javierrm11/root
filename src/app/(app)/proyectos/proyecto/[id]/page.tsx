import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/primitives";
import { ProjectView } from "@/features/proyectos/components/project-view";

type Params = Promise<{ id: string }>;

export default function ProjectPage({ params }: { params: Params }) {
  return (
    <>
      <Link href="/proyectos" className="-ml-1 mb-2 inline-flex h-11 items-center gap-0.5 text-[15px] font-semibold text-acc">
        <Icon name="chevron-left" size={22} />
        Proyectos
      </Link>
      <Suspense fallback={<Skeleton lines={6} />}>
        <Project params={params} />
      </Suspense>
    </>
  );
}

async function Project({ params }: { params: Params }) {
  const { id } = await params;
  return <ProjectView id={id} />;
}
