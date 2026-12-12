import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense } from "react";
import { AccentHeader } from "@/components/ui/accent-header";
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
type SearchParams = Promise<{ tema?: string | string[]; apartado?: string | string[] }>;

// Leer un PDF largo al subirlo puede tardar.
export const maxDuration = 300;

export default function SubjectPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Subject params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

async function Subject({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <SubjectView id={id} tema={first(query.tema)} apartado={first(query.apartado)} />;
}

/**
 * `tema` y `apartado` vienen del enlace del aviso (`?tema=<id>&apartado=resumen|formulas`): abren ese
 * tema en su resumen o sus fórmulas. Un tema que no es de la asignatura o un apartado desconocido se ignoran.
 */
async function SubjectView({ id, tema, apartado }: { id: string; tema?: string; apartado?: string }) {
  "use cache: private";
  screenCache();
  const [{ userId, subject, generalFiles, topics, pct, exams, nextExam, summaryFigures }, time, requests] = await Promise.all([
    getSubjectDetail(id),
    getSubjectTime(id),
    getClaudeRequests(),
  ]);

  // El tema del enlace o, si no, el primero con prioridad: es lo que toca estudiar.
  const firstPriority = topics.findIndex((t) => t.mastery <= 1 && t.files.length > 0);
  const linked = topics.find((t) => t.id === tema?.toLowerCase())?.id;
  const openTopic = linked ?? topics[Math.max(0, firstPriority)]?.id;
  const subjectRef = [{ id: subject.id, name: subject.name }];
  // Solo lo que necesitan las pastillas «Temas que entran» del examen.
  const topicOptions = topics.map((t) => ({ id: t.id, subject_id: t.subject_id, title: t.title }));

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
        figures={summaryFigures}
        defaultTab={linked === topic.id && (apartado === "resumen" || apartado === "formulas") ? apartado : undefined}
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
      defaultId={openTopic}
      items={[...topicTabs, { id: "nuevo", label: "+ Tema", panel: newTopic }]}
    />
  );
  const examsPanel = (
    <section className="flex flex-col items-start rounded-[22px] bg-surface px-[18px] pt-1.5 pb-3">
      <h2 className="sr-only">Exámenes</h2>
      {exams.length ? (
        <div className="w-full">
          {exams.map((exam) => (
            <ExamRow key={exam.id} exam={exam} days={exam.days} title={exam.title ?? subject.name} subjects={subjectRef} topics={topicOptions} fixedSubject compact />
          ))}
        </div>
      ) : (
        <p className="pt-3 text-sm text-muted">Añade la fecha del examen para ver la cuenta atrás y cuándo empezar.</p>
      )}
      <AddExamSheet subjects={subjectRef} topics={topicOptions} subjectId={subject.id} trigger={{ label: "Añadir examen", variant: "action" }} />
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

  return (
    <div className="flex flex-col">
      <AccentHeader
        fullWidth
        back={{ href: "/estudios", label: "Asignaturas" }}
        title={subject.name}
        subtitle={
          <>
            Dominio {pct} % · <Link href="/estudios/tiempo">{formatDuration(time.total)} estudiados</Link>
          </>
        }
        stat={
          nextExam
            ? { value: Math.max(0, nextExam.days), label: `${nextExam.days === 1 ? "día" : "días"} para el ${EXAM_KINDS[nextExam.kind].label.toLowerCase()}` }
            : null
        }
      >
        {time.timer && <TimerCard timer={time.timer} inverse />}
        <div className="flex flex-wrap gap-2">
          {!time.timer && <StartTimerButton subjectId={subject.id} topicId={null} inverse />}
          <AskClaude kind="subject" context={{ subject: subject.name, subjectId: subject.id }} label="Pedir a Claude" variant="inverse" />
        </div>
      </AccentHeader>

      {/* Las pestañas montan sobre la cabecera. */}
      <div className="relative -mt-3.5 w-full">
        <Tabs
          label="Secciones de la asignatura"
          items={[
            { id: "temas", label: "Temas", panel: topicsPanel },
            { id: "examenes", label: "Exámenes", panel: examsPanel },
            { id: "archivos", label: "Archivos", panel: filesPanel },
          ]}
        />
      </div>

      {subject.description && <p className="mt-6 text-sm text-muted">{subject.description}</p>}
      <div className="mt-6 flex w-full flex-wrap items-center justify-between gap-3 [&>p]:mb-0">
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
