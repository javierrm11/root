import { Suspense } from "react";
import { screenCache } from "@/lib/cache";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Markdown } from "@/components/ui/markdown";
import { Section, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { PRACTICE_MODES } from "@/lib/constants";
import { repeatPractice } from "@/features/estudios/actions";
import { EXAM_PASS_SCORE, examPassed, examScoreLabel, practiceSetTitle } from "@/features/estudios/logic";
import { ExamLive, type ExamItem } from "@/features/estudios/components/exam-live";
import { PracticeLive, type LiveItem } from "@/features/estudios/components/practice-live";
import { getPracticeView } from "@/features/estudios/queries";
import { StudyTracker } from "@/features/estudios/components/study-tracker";
import { getSubjectTime } from "@/features/estudios/time-queries";
import { getClaudeRequests } from "@/features/estudios/ask-queries";
import { AskClaude } from "@/features/estudios/components/ask-claude";

export const metadata = { title: "Práctica" };

type Params = Promise<{ id: string }>;

export default function PracticePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton lines={6} />}>
      <Practice params={params} />
    </Suspense>
  );
}

async function Practice({ params }: { params: Params }) {
  const { id } = await params;
  return <PracticeView id={id} />;
}

async function PracticeView({ id }: { id: string }) {
  "use cache: private";
  screenCache();
  const { set, items, type, topic, next, figures, number } = await getPracticeView(id);
  const [time, requests] = await Promise.all([getSubjectTime(topic.subjectId), getClaudeRequests()]);
  const md = (text: string) => <Markdown figures={figures}>{text}</Markdown>;
  const ctx = { subject: topic.subjectName, topic: topic.title, topicId: topic.id, typeId: type.id, typeName: type.name };
  const typeHref = `/estudios/ejercicio/${type.id}`;

  const title = practiceSetTitle(set, number);
  const isExam = set.mode === "examen";
  const graded = isExam && set.corrected_at !== null;

  // El Markdown (con fórmulas) se pinta aquí y llega hecho al componente de cliente.
  // En un examen la solución (los criterios del profesor) no se pinta ni se manda: solo la ve Claude por MCP.
  const live: LiveItem[] = isExam
    ? []
    : items.map((i) => ({
        id: i.id,
        question: md(i.question),
        options: i.options?.map((o, n) => <Markdown key={n} figures={figures}>{o}</Markdown>) ?? null,
        correctOption: i.correct_option,
        answer: i.answer ? md(i.answer) : null,
        hint: i.hint ? md(i.hint) : null,
        solution: md(i.solution),
        chosen: i.chosen_option,
        correct: i.correct,
      }));
  const examItems: ExamItem[] = isExam ? items.map((i) => ({ id: i.id, question: md(i.question), hint: i.hint ? md(i.hint) : null })) : [];

  // Sale en el resumen de una tanda terminada o con todo respondido (PracticeLive no pinta `outcome` antes).
  const repeat = (
    <ActionButton action={repeatPractice.bind(null, set.id)} className={buttonClass({ variant: "ghost" })}>
      <Icon name="repeat" size={18} />
      Repetir tanda
    </ActionButton>
  );
  const anotherSet = (
    <div className="flex flex-wrap gap-2">
      <AskClaude kind="practice" context={ctx} label="Pedir otra tanda a Claude" variant="primary" defaults={{ modalidad: set.mode }} saved={requests} />
      {repeat}
    </div>
  );
  const outcome = {
    pass: (
      <>
        <p className="text-[15px]">Tipo de ejercicio dominado. {next ? `Toca el siguiente: ${next.name}.` : "Has dominado todos los tipos del tema."}</p>
        <div className="flex flex-wrap gap-2">
          {next ? (
            <ButtonLink href={`/estudios/ejercicio/${next.id}`} icon="chevron-right">
              Siguiente tipo
            </ButtonLink>
          ) : (
            <ButtonLink href={`/estudios/asignatura/${topic.subjectId}`}>Volver a la asignatura</ButtonLink>
          )}
          <ButtonLink href={typeHref} variant="ghost">
            Ver la guía
          </ButtonLink>
          {repeat}
        </div>
      </>
    ),
    fail: (
      <>
        <p className="text-[15px]">Repasa la guía y haz otra tanda centrada en lo que has fallado.</p>
        {anotherSet}
        <ButtonLink href={typeHref} variant="ghost">
          Ver la guía
        </ButtonLink>
      </>
    ),
  };

  // Lo que se ve al terminar un examen (se pinta aquí para no mandar nada de más al cliente).
  const passedExam = examPassed(set.score);
  const examDone = (
    <div className="flex flex-col gap-3.5">
      {graded ? (
        <>
          <Section>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className={cn("text-[56px] leading-none font-bold tracking-[-0.04em] tabular-nums", passedExam ? "text-gym" : "text-work")}>
                {examScoreLabel(set.score)}
              </span>
              <span className="pb-1.5 text-[15px] text-muted">
                {passedExam ? "Suficiente para dominar el tipo" : `Para dominar el tipo hace falta un ${EXAM_PASS_SCORE}`}
              </span>
            </div>
            {set.feedback && <div className="mt-3">{md(set.feedback)}</div>}
          </Section>
          {items.map((i, n) => (
            <Section key={i.id} title={`Ejercicio ${n + 1}`}>
              {md(i.question)}
              {i.feedback && (
                <div className="tinted tone-work mt-3 rounded-xl p-3.5 text-fg">
                  <span className="section-title mb-1 block">Comentario de Claude</span>
                  {md(i.feedback)}
                </div>
              )}
            </Section>
          ))}
        </>
      ) : (
        <Section title="Examen terminado">
          <p className="text-[15px]">
            Pásale a Claude, en el chat, las fotos de tu examen para que lo corrija con los criterios del profesor y te dé la nota.
          </p>
        </Section>
      )}
      <div className="flex flex-wrap gap-2">
        <AskClaude
          kind="grade_exam"
          context={{ ...ctx, setId: set.id, setTitle: title }}
          label={graded ? "Corregir de nuevo con Claude" : "Corregir con Claude"}
          variant="primary"
        />
        {repeat}
      </div>
    </div>
  );

  return (
    <>
      <StudyTracker subjectId={topic.subjectId} topicId={topic.id} todaySeconds={time.today} timerRunning={Boolean(time.timer)} />
      <PageHeader
        title={title}
        eyebrow={`${PRACTICE_MODES[set.mode].label} · ${type.name}`}
        back={{ href: typeHref, label: "Tipo de ejercicio" }}
        actions={
          // Un examen corregido ya no se edita: se crea otro.
          graded ? undefined : <AskClaude kind="edit_practice" context={{ ...ctx, setId: set.id, setTitle: title }} label="Pedir cambios a Claude" variant="ghost" />
        }
      />
      {isExam ? (
        examItems.length ? (
          <ExamLive setId={set.id} items={examItems} finished={Boolean(set.finished_at)} done={examDone} />
        ) : (
          <p className="text-sm text-muted">Esta tanda no tiene ejercicios.</p>
        )
      ) : live.length ? (
        <PracticeLive setId={set.id} mode={set.mode} items={live} finished={Boolean(set.finished_at)} outcome={outcome} />
      ) : (
        <p className="text-sm text-muted">Esta tanda no tiene ejercicios.</p>
      )}
    </>
  );
}
