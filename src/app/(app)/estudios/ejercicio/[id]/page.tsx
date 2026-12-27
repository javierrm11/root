import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense } from "react";
import { AccentHeader } from "@/components/ui/accent-header";
import { ActionButton } from "@/components/ui/action-button";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Markdown } from "@/components/ui/markdown";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { EXERCISE_STATUS, PRACTICE_MODES, keysOf } from "@/lib/constants";
import { formatShortDay } from "@/lib/dates";
import { deleteRow } from "@/features/common/actions";
import { deleteExerciseType, setExerciseStatus } from "@/features/estudios/actions";
import { exerciseTypeMeta } from "@/features/estudios/components/exercise-types";
import { MethodBadge } from "@/features/estudios/components/method-badge";
import { EXAM_PASS_SCORE, PASS_RATIO, examPassed, examRatio, examScoreLabel, passed, practiceSetTitle } from "@/features/estudios/logic";
import { getExerciseTypeView } from "@/features/estudios/queries";
import { StudyTracker } from "@/features/estudios/components/study-tracker";
import { getSubjectTime } from "@/features/estudios/time-queries";
import { getClaudeRequests } from "@/features/estudios/ask-queries";
import { AskClaude } from "@/features/estudios/components/ask-claude";

export const metadata = { title: "Tipo de ejercicio" };

type Params = Promise<{ id: string }>;

export default function ExerciseTypePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <ExerciseTypeView params={params} />
    </Suspense>
  );
}

async function ExerciseTypeView({ params }: { params: Params }) {
  const { id } = await params;
  return <ExerciseTypeViewView id={id} />;
}

async function ExerciseTypeViewView({ id }: { id: string }) {
  "use cache: private";
  screenCache();
  const { type, topic, sets, next, figures } = await getExerciseTypeView(id);
  const [time, requests] = await Promise.all([getSubjectTime(topic.subjectId), getClaudeRequests()]);
  const ctx = { subject: topic.subjectName, topic: topic.title, topicId: topic.id, typeId: type.id, typeName: type.name };

  // Las tandas vienen de la más nueva a la más antigua.
  const open = sets.find((s) => s.progress && s.progress.total > 0);
  // Un examen sin corregir no tiene resultado: la estadística usa la última tanda con resultado.
  const last = sets.find((s) => s.finished_at && s.total && (s.mode !== "examen" || examRatio(s.score) !== null));
  const lastRatio = last ? (last.mode === "examen" ? examRatio(last.score) : (last.correct ?? 0) / (last.total ?? 1)) : null;

  const guidePanel = (
    <article className="flex flex-col gap-5 rounded-[22px] bg-surface px-[18px] pt-[22px] pb-1.5">
      {type.guide ? (
        <>
          <MethodBadge method={type.guide_method} source={type.guide_source} />
          <Markdown figures={figures}>{type.guide}</Markdown>
        </>
      ) : (
        <EmptyState icon="lightbulb" title="Sin guía todavía">
          Pídele a Claude un poco de teoría, los pasos para resolverlo y un ejemplo resuelto. La guardará aquí.
        </EmptyState>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line">
        <AskClaude kind="guide" context={ctx} label={type.guide ? "Pedir otra guía a Claude" : "Pedir guía a Claude"} variant="action" saved={requests} />
        {type.guide_at && <span className="text-xs font-bold text-muted">Guardada el {formatShortDay(type.guide_at.slice(0, 10))}</span>}
      </div>
    </article>
  );

  const practicePanel = (
    <div className="rounded-[22px] bg-surface px-[18px] pt-1.5 pb-3">
      {keysOf(PRACTICE_MODES).map((mode) => (
        <div key={mode} className="flex min-h-[72px] items-center justify-between gap-3 border-b border-line">
          <span>
            <span className="block text-[15px] font-bold">{PRACTICE_MODES[mode].label}</span>
            <span className="block text-[13px] font-semibold text-muted">{PRACTICE_MODES[mode].short}</span>
          </span>
          <AskClaude kind="practice" context={ctx} label="Pedir a Claude" variant="pill" defaults={{ modalidad: mode }} saved={requests} />
        </div>
      ))}
      <p className="mt-3 text-[13px] font-semibold text-muted">
        Con un {PASS_RATIO * 100} % o más, el tipo pasa a dominado. En un examen, con un {EXAM_PASS_SCORE} o más de nota.
      </p>
    </div>
  );

  const setsPanel = (
    <section className="rounded-[22px] bg-surface px-[18px] pt-1.5 pb-3">
      <h2 className="sr-only">Tandas</h2>
      {sets.length ? (
        sets.map((s, i) => {
          const isExam = s.mode === "examen";
          // Un examen terminado se ve con su nota, o «Sin corregir» hasta que Claude lo corrija.
          const result = isExam ? (s.finished_at ? (examScoreLabel(s.score) ?? "Sin corregir") : null) : s.finished_at && s.total ? `${s.correct}/${s.total}` : null;
          const tone = !result
            ? "tone-mut"
            : isExam
              ? s.score === null
                ? "tone-mut"
                : examPassed(s.score)
                  ? "tone-gym"
                  : "tone-work"
              : passed(s.correct ?? 0, s.total ?? 0)
                ? "tone-gym"
                : "tone-work";
          return (
            <div key={s.id} className="flex items-center gap-1 border-b border-line">
              <Link href={`/estudios/practica/${s.id}`} prefetch className="flex min-h-[60px] min-w-0 flex-1 items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-fg">{practiceSetTitle(s, sets.length - i)}</span>
                  <span className="block text-[13px] text-muted">
                    {PRACTICE_MODES[s.mode].label} · {formatShortDay(s.created_at.slice(0, 10))}
                  </span>
                </span>
                <span className={cn("text-xs font-extrabold whitespace-nowrap text-[var(--c)]", tone)}>
                  {result ?? (isExam ? "Sin terminar" : s.progress ? `Sin terminar · ${s.progress.done} de ${s.progress.total}` : "Terminada")}
                </span>
              </Link>
              <ActionButton
                action={deleteRow.bind(null, "practice_sets", s.id)}
                confirm="¿Borrar esta tanda?"
                label="Borrar tanda"
                className="grid size-11 shrink-0 place-items-center text-muted"
              >
                <Icon name="x" size={15} />
              </ActionButton>
            </div>
          );
        })
      ) : (
        <p className="py-3 text-sm text-muted">Aún no has hecho ninguna tanda de este tipo.</p>
      )}
    </section>
  );

  return (
    <div className="flex flex-col">
      <AccentHeader
        wide
        back={{ href: `/estudios/asignatura/${topic.subjectId}`, label: topic.subjectName }}
        eyebrow={topic.title}
        title={type.name}
        // Sin «con guía»: aquí ya se ve.
        subtitle={[type.description, exerciseTypeMeta({ ...type, guide: null })].filter(Boolean).join(" · ")}
        stat={lastRatio !== null ? { value: `${Math.round(lastRatio * 100)} %`, label: "en la última tanda" } : null}
      >
        <div className="flex max-w-full flex-wrap gap-1 self-start rounded-[18px] border-[1.5px] border-ink p-1" role="group" aria-label="Estado">
          {keysOf(EXERCISE_STATUS).map((status) => (
            <ActionButton
              key={status}
              action={setExerciseStatus.bind(null, type.id, status)}
              pressed={type.status === status}
              className={cn("min-h-11 rounded-[13px] px-4 text-[13px] font-extrabold", type.status === status && "bg-ink text-accent")}
            >
              {EXERCISE_STATUS[status].label}
            </ActionButton>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {open && (
            <ButtonLink href={`/estudios/practica/${open.id}`} prefetch variant="inverseFill">
              {open.mode === "examen" ? "Hacer el examen" : `Seguir la tanda · ${open.progress!.done} de ${open.progress!.total}`}
            </ButtonLink>
          )}
          <AskClaude kind="practice" context={ctx} label="Pedir tanda a Claude" variant={open ? "inverse" : "inverseFill"} saved={requests} />
        </div>
      </AccentHeader>

      {/* Las pestañas montan sobre la cabecera. */}
      <div className="relative mx-auto -mt-3.5 flex w-full max-w-[828px] flex-col">
        <Tabs
          label="Secciones del tipo de ejercicio"
          items={[
            { id: "guia", label: "Guía", panel: guidePanel },
            { id: "practicar", label: "Practicar", panel: practicePanel },
            { id: "tandas", label: sets.length ? `Tandas · ${sets.length}` : "Tandas", panel: setsPanel },
          ]}
        />

        {next && (
          <Link
            href={`/estudios/ejercicio/${next.id}`}
            prefetch
            className="mt-3.5 flex min-h-[68px] items-center justify-between gap-3 rounded-[22px] bg-surface px-[18px] py-3"
          >
            <span>
              <span className="block text-xs font-bold text-muted">Siguiente tipo</span>
              <span className="block text-[15px] font-extrabold text-fg">{next.name}</span>
            </span>
            <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
          </Link>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <StudyTracker subjectId={topic.subjectId} topicId={topic.id} todaySeconds={time.today} timerRunning={Boolean(time.timer)} plain />
          <ActionButton
            action={deleteExerciseType.bind(null, type.id)}
            confirm={`¿Borrar «${type.name}» con su guía y sus tandas?`}
            className="ml-auto min-h-11 text-[13px] font-bold text-muted"
          >
            Borrar tipo de ejercicio
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
