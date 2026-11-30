import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { FormSheet } from "@/components/ui/form-sheet";
import { InlineAdd } from "@/components/ui/inline-add";
import { Skeleton } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/tabs";
import { EXAM_KINDS } from "@/lib/constants";
import { addTopic, deleteSubject, saveSubject } from "@/features/estudios/actions";
import { AddExamSheet, ExamRow } from "@/features/estudios/components/exams";
import { SubjectFields } from "@/features/estudios/components/fields";
import { FileRow, TopicPanel, UploadFileSheet } from "@/features/estudios/components/topic-item";
import { getSubjectDetail } from "@/features/estudios/queries";
import { StartTimerButton, TimerCard } from "@/features/estudios/components/time";
import { StudyTracker } from "@/features/estudios/components/study-tracker";
import { formatDuration } from "@/features/estudios/time";
import { getSubjectTime } from "@/features/estudios/time-queries";
import { getClaudeRequests } from "@/features/estudios/ask-queries";
import { AskClaude } from "@/features/estudios/components/ask-claude";

type Params = Promise<{ id: string }>;

// Leer un PDF largo al subirlo puede tardar.
export const maxDuration = 300;

export default function SubjectPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Subject params={params} />
    </Suspense>
  );
}

async function Subject({ params }: { params: Params }) {
  const { id } = await params;
  return <SubjectView id={id} />;
}

async function SubjectView({ id }: { id: string }) {
  "use cache: private";
  screenCache();
  const [{ userId, subject, generalFiles, topics, pct, exams, nextExam }, time, requests] = await Promise.all([
    getSubjectDetail(id),
    getSubjectTime(id),
    getClaudeRequests(),
  ]);

  // El primer tema con prioridad se abre solo: es lo que toca estudiar.
  const firstPriority = topics.findIndex((t) => t.mastery <= 1 && t.files.length > 0);
  const subjectRef = [{ id: subject.id, name: subject.name }];

  const topicTabs = topics.map((topic) => ({
    id: topic.id,
    label: topic.title,
    panel: (
      <TopicPanel
        topic={topic}
        subjectId={subject.id}
        subjectName={subject.name}
        userId={userId}
        seconds={time.byTopic.get(topic.id) ?? 0}
        canStart={!time.timer}
        requests={requests}
      />
    ),
  }));
  const newTopic = (
    <div className="rounded-[22px] bg-surface p-[18px]">
      <InlineAdd action={addTopic.bind(null, subject.id)} placeholder="Nuevo tema…" />
    </div>
  );

  const topicsPanel = (
    <Tabs
      variant="chips"
      label="Temas"
      defaultId={topics[Math.max(0, firstPriority)]?.id}
      items={[...topicTabs, { id: "nuevo", label: "+ Tema", panel: newTopic }]}
    />
  );
  const examsPanel = (
    <section className="flex flex-col items-start rounded-[22px] bg-surface px-[18px] pt-1.5 pb-3">
      <h2 className="sr-only">Exámenes</h2>
      {exams.length ? (
        <div className="w-full">
          {exams.map((exam) => (
            <ExamRow key={exam.id} exam={exam} days={exam.days} title={exam.title ?? subject.name} subjects={subjectRef} fixedSubject compact />
          ))}
        </div>
      ) : (
        <p className="pt-3 text-sm text-muted">Añade la fecha del examen para ver la cuenta atrás y cuándo empezar.</p>
      )}
      <AddExamSheet subjects={subjectRef} subjectId={subject.id} trigger={{ label: "Añadir examen", variant: "action" }} />
    </section>
  );
  const filesPanel = (
    <section className="flex flex-col items-start rounded-[22px] bg-surface px-[18px] pt-1.5 pb-3">
      <h2 className="sr-only">Archivos de la asignatura</h2>
      {generalFiles.length ? (
        <div className="w-full">
          {generalFiles.map((file) => (
            <FileRow key={file.id} file={file} />
          ))}
        </div>
      ) : (
        <p className="pt-3 text-sm text-muted">Guía docente, calendario y lo que valga para toda la asignatura.</p>
      )}
      <UploadFileSheet subjectId={subject.id} topicId={null} userId={userId} />
    </section>
  );

  const examLabel = nextExam ? EXAM_KINDS[nextExam.kind].label.toLowerCase() : "";

  return (
    <div className="flex flex-col">
      {/* A todo el ancho: la sombra pinta el color hasta los bordes y clip-path la recorta arriba y abajo. */}
      <header className="-mt-[calc(env(safe-area-inset-top)+20px)] bg-accent pt-[calc(env(safe-area-inset-top)+24px)] pb-7 text-ink shadow-[0_0_0_100vmax_var(--accent)] [clip-path:inset(0_-100vmax)] md:-mt-[calc(env(safe-area-inset-top)+32px)] md:pt-[calc(env(safe-area-inset-top)+24px)]">
        <div className="mx-auto flex max-w-[828px] flex-col gap-4">
          <Link href="/estudios" className="inline-flex min-h-8 items-center self-start text-sm font-bold">
            ‹ Asignaturas
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em]">{subject.name}</h1>
              <p className="mt-1.5 text-sm font-semibold">
                Dominio {pct} % ·{" "}
                <Link href="/estudios/tiempo">{formatDuration(time.total)} estudiados</Link>
              </p>
            </div>
            {nextExam && (
              <div className="text-right">
                <span className="block text-[44px] leading-none font-extrabold">{Math.max(0, nextExam.days)}</span>
                <span className="text-[13px] font-bold">
                  {nextExam.days === 1 ? "día" : "días"} para el {examLabel}
                </span>
              </div>
            )}
          </div>
          {time.timer && <TimerCard timer={time.timer} inverse />}
          <div className="flex flex-wrap gap-2">
            {!time.timer && <StartTimerButton subjectId={subject.id} topicId={null} inverse />}
            <AskClaude kind="subject" context={{ subject: subject.name, subjectId: subject.id }} label="Pedir a Claude" variant="inverse" />
          </div>
        </div>
      </header>

      {/* Las pestañas montan sobre la cabecera. */}
      <div className="relative mx-auto -mt-3.5 w-full max-w-[828px]">
        <Tabs
          label="Secciones de la asignatura"
          items={[
            { id: "temas", label: "Temas", panel: topicsPanel },
            { id: "examenes", label: "Exámenes", panel: examsPanel },
            { id: "archivos", label: "Archivos", panel: filesPanel },
          ]}
        />
      </div>

      {subject.description && <p className="mx-auto mt-6 w-full max-w-[828px] text-sm text-muted">{subject.description}</p>}
      <div className="mx-auto mt-6 flex w-full max-w-[828px] flex-wrap items-center justify-between gap-3 [&>p]:mb-0">
        <StudyTracker subjectId={subject.id} todaySeconds={time.today} timerRunning={Boolean(time.timer)} />
        <div className="ml-auto flex items-center gap-5">
          <FormSheet
            title="Editar asignatura"
            trigger={{ label: "Editar asignatura" }}
            action={saveSubject.bind(null, subject.id)}
            upload={{ userId, folder: "covers", accept: "image/*", label: "Cambiar foto de portada (opcional)" }}
          >
            <SubjectFields subject={subject} />
          </FormSheet>
          <ActionButton
            action={deleteSubject.bind(null, subject.id)}
            confirm={`¿Borrar «${subject.name}» con todos sus temas, archivos y exámenes?`}
            className="min-h-11 text-[13px] font-semibold text-muted"
          >
            Borrar asignatura
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
