import { Suspense } from "react";
import { screenCache } from "@/lib/cache";
import { ActionButton } from "@/components/ui/action-button";
import { BarChart } from "@/components/ui/bar-chart";
import { Icon } from "@/components/ui/icon";
import { EmptyState, ProgressBar, Row, RowList, Section, Skeleton, Stat, StatRow } from "@/components/ui/primitives";
import { formatShortDay } from "@/lib/dates";
import { deleteRow } from "@/features/common/actions";
import { TimerCard } from "@/features/estudios/components/time";
import { formatDuration } from "@/features/estudios/time";
import { getStudyTime } from "@/features/estudios/time-queries";

export const metadata = { title: "Tiempo de estudio" };

export default function TiempoPage() {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Time />
    </Suspense>
  );
}

async function Time() {
  "use cache: private";
  screenCache();
  const time = await getStudyTime();
  const max = Math.max(1, ...time.subjects.map((s) => s.seconds));

  return (
    <>
      {time.timer && <TimerCard timer={time.timer} />}
      <StatRow>
        <Stat value={formatDuration(time.today)} label="Hoy" accent />
        <Stat value={formatDuration(time.week)} label="Esta semana" />
        <Stat value={formatDuration(time.total)} label="En total" />
      </StatRow>

      {!time.total && (
        <EmptyState icon="clock" title="Aún no hay tiempo registrado">
          Se cuenta solo mientras estás en una asignatura o un tema. Si estudias en papel, usa «Empezar a estudiar».
        </EmptyState>
      )}

      {time.total > 0 && (
        <Section title="Por semanas">
          <BarChart
            caption="Tiempo estudiado en las últimas 8 semanas"
            bars={time.weeks.map((w) => ({ label: formatShortDay(w.start).split(" ")[0], value: w.seconds, display: formatDuration(w.seconds) }))}
          />
        </Section>
      )}

      {time.subjects.length > 0 && (
        <Section title="Por asignatura">
          {time.subjects.map((s) => (
            <details key={s.id} className="border-t border-line first-of-type:border-t-0">
              <summary className="flex min-h-14 flex-col justify-center gap-1.5 py-2">
                <span className="flex justify-between gap-3 text-sm font-semibold">
                  <span>{s.name}</span>
                  <span className="font-mono text-[13px] text-muted">{formatDuration(s.seconds)}</span>
                </span>
                <ProgressBar value={(s.seconds / max) * 100} tone="study" />
              </summary>
              <RowList className="pl-3">
                {s.topics.map((t) => (
                  <Row key={t.id} title={t.title} trailing={<span className="font-mono text-[13px] text-muted">{formatDuration(t.seconds)}</span>} />
                ))}
                {!s.topics.length && <p className="py-2 text-[13px] text-muted">Sin tiempo en temas concretos.</p>}
              </RowList>
            </details>
          ))}
        </Section>
      )}

      {time.recent.length > 0 && (
        <Section title="Últimos registros">
          <RowList>
            {time.recent.map((r) => (
              <Row
                key={r.id}
                title={[r.subjectName, r.topicTitle].filter(Boolean).join(" · ")}
                subtitle={`${formatShortDay(r.day)} · ${r.source === "manual" ? "Cronómetro" : "Automático"}`}
                trailing={
                  <span className="flex items-center gap-1">
                    <span className="font-mono text-[13px] font-semibold">{formatDuration(r.seconds)}</span>
                    <ActionButton
                      action={deleteRow.bind(null, "study_sessions", r.id)}
                      confirm="¿Borrar este registro de tiempo?"
                      label="Borrar registro"
                      className="grid size-9 place-items-center text-muted"
                    >
                      <Icon name="x" size={15} />
                    </ActionButton>
                  </span>
                }
              />
            ))}
          </RowList>
        </Section>
      )}
    </>
  );
}
