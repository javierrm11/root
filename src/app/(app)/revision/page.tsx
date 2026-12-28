import { Suspense } from "react";
import { screenCache } from "@/lib/cache";
import { PageHeader } from "@/components/layout/page-header";
import { Dot, Row, RowList, Section, Skeleton } from "@/components/ui/primitives";
import { formatShortDay } from "@/lib/dates";
import { formatHours } from "@/lib/format";
import { getWeekReview } from "@/features/revision/queries";

export const metadata = { title: "Revisión semanal" };

export default function RevisionPage() {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Review />
    </Suspense>
  );
}

async function Review() {
  "use cache: private";
  screenCache();
  const { start, end, stats } = await getWeekReview();
  const numbers = [
    { label: "Estudio en la agenda", value: formatHours(stats.estudio_h), tone: "study" as const },
    { label: "Entrenos terminados", value: String(stats.entrenos), tone: "gym" as const },
    { label: "Vídeos publicados", value: String(stats.videos), tone: "content" as const },
    { label: "Horas de proyectos", value: formatHours(stats.freelance_h), tone: "work" as const },
    { label: "Hábitos cumplidos", value: `${stats.habitos_pct} %`, tone: "acc" as const },
    { label: "Facturas sin cobrar", value: String(stats.facturas_pendientes), tone: "mut" as const },
  ];

  return (
    <>
      <PageHeader title="Revisión" eyebrow={`Semana del ${formatShortDay(start)} al ${formatShortDay(end)}`} back={{ href: "/areas", label: "Áreas" }} />
      <Section title="La semana en números">
        <RowList>
          {numbers.map((n) => (
            <Row key={n.label} leading={<Dot tone={n.tone} />} title={n.label} trailing={<span className="font-mono text-sm font-semibold">{n.value}</span>} />
          ))}
        </RowList>
      </Section>
    </>
  );
}
