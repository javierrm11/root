import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense, type ReactNode } from "react";
import { MenuSheet } from "@/components/layout/menu-sheet";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { ActionButton } from "@/components/ui/action-button";
import { Brote, type BroteMood } from "@/components/ui/brote";
import { Icon } from "@/components/ui/icon";
import { Chip, EmptyState, Group, GroupRows, IconBadge, Row, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { EXAM_KINDS, INVOICE_STATUS } from "@/lib/constants";
import { capitalize, formatDay, formatLongDay } from "@/lib/dates";
import { formatMoney, plural } from "@/lib/format";
import { toggleHabit } from "@/features/hoy/actions";
import { AddAgendaSheet, AgendaRows, WeekStrip } from "@/features/hoy/components";
import { getToday } from "@/features/hoy/queries";
import { TaskRow } from "@/features/contenido/components/task-row";
import { StudyTaskRow } from "@/features/estudios/components/plan";
import { GoalProgress } from "@/features/objetivos/components";
import { TimerCard } from "@/features/estudios/components/time";
import { formatDuration } from "@/features/estudios/time";
import { getTimeToday } from "@/features/estudios/time-queries";

export default function HoyPage() {
  return (
    <Suspense fallback={<Skeleton lines={8} />}>
      <Today />
    </Suspense>
  );
}

/** Enlace pequeño a la derecha del título de un grupo. */
function GroupLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-8 items-center text-sm font-bold text-acc">
      {children}
    </Link>
  );
}

async function Today() {
  "use cache: private";
  screenCache();
  const [{ today, now, agenda, habits, streak, nextExam, priority, freelance, content, gym, goals, plan, unread, week }, study] = await Promise.all([
    getToday(),
    getTimeToday(),
  ]);
  const habitsDone = habits.filter((h) => h.done).length;
  const pending = plan.tasks.filter((t) => !t.done);
  const hour = Number(now.slice(0, 2));
  const greeting = hour < 13 ? "¡Buenos días!" : hour < 21 ? "¡Buenas tardes!" : "¡Buenas noches!";

  const examLine = nextExam && (
    <>
      {nextExam.days === 1 ? "Queda" : "Quedan"} <strong className="font-extrabold text-fg">{plural(nextExam.days, "día")}</strong> para {nextExam.subjectName} ·{" "}
      {EXAM_KINDS[nextExam.kind].label}.
    </>
  );

  // Lo que dice Brote: lo siguiente que toca, o cómo vas.
  let mood: BroteMood = "feliz";
  let kicker = "Hoy";
  let headline: ReactNode = "Día tranquilo";
  let sub: ReactNode = "Aprovecha para adelantar algo o descansar.";
  if (pending.length) {
    const more = pending.length - 1;
    kicker = "Hoy toca";
    headline = pending[0].title;
    sub = (
      <>
        {more > 0 && `y ${more} ${more === 1 ? "tarea más" : "tareas más"}. `}
        {examLine}
      </>
    );
  } else if (plan.tasks.length) {
    mood = "celebra";
    headline = "¡Plan de hoy completado!";
    sub = streak > 0 ? `Llevas ${streak} ${streak === 1 ? "día" : "días"} de racha.` : examLine;
  } else if (plan.overdue) {
    mood = "piensa";
    kicker = "Ojo";
    headline = `${plan.overdue} ${plan.overdue === 1 ? "tarea atrasada" : "tareas atrasadas"}`;
    sub = (
      <Link href="/estudios/plan" className="font-extrabold text-acc underline">
        Reorganízalas en Plan
      </Link>
    );
  } else if (nextExam) {
    mood = "piensa";
    kicker = "Examen";
    headline = `${nextExam.days === 1 ? "Queda" : "Quedan"} ${plural(nextExam.days, "día")}`;
    sub = (
      <>
        para {nextExam.subjectName} · {EXAM_KINDS[nextExam.kind].label}.{" "}
        <Link href="/estudios/plan" className="font-extrabold text-acc underline">
          Pide el plan a Claude
        </Link>
        .
      </>
    );
  }

  const contentNext = content.today.length > 0 || content.tomorrow.length > 0;
  const gymToday = gym.active || gym.routines.length > 0;

  return (
    <>
      <header className="flex items-center gap-3">
        <MenuSheet>
          <Brote size={48} mood={mood} label="Abrir menú" />
        </MenuSheet>
        <span className="hidden md:block">
          <Brote size={48} mood={mood} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-muted">{capitalize(formatLongDay(today))}</p>
          <h1 className="text-[22px] leading-tight font-extrabold tracking-[-0.02em]">{greeting}</h1>
        </div>
        <ThemeToggle />
        <Link href="/avisos" aria-label={unread ? `Avisos, ${unread} sin leer` : "Avisos"} className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-surface shadow-[var(--shadow)]">
          <Icon name="bell" size={20} />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-bg bg-[#d92d4b] px-1 text-[11px] font-extrabold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
      </header>

      <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-9">
        <div>
          <div data-brote className="px-1">
            <p className="text-sm font-bold text-acc">{kicker}</p>{" "}
            <h2 className="mt-1 text-4xl leading-[1.08] font-extrabold tracking-[-0.035em] md:text-5xl lg:text-[52px]">{headline}</h2>
            {sub && <p className="mt-2.5 text-base leading-snug font-medium text-muted md:text-lg">{sub}</p>}
          </div>

          <WeekStrip week={week} today={today} className="mt-6 lg:hidden" />

          {study.timer && (
            <div className="mt-7 [&>div]:mb-0">
              <TimerCard timer={study.timer} />
            </div>
          )}
          {study.seconds > 0 && (
            <Group>
              <GroupRows>
                <Row large href="/estudios/tiempo" leading={<IconBadge icon="clock" tone="study" />} title={`Hoy has estudiado ${formatDuration(study.seconds)}`} />
              </GroupRows>
            </Group>
          )}

          <Group title="Tu plan de hoy" aside={<GroupLink href="/estudios/plan">{plan.tasks.length ? `${plan.tasks.length - pending.length} de ${plan.tasks.length}` : "Plan"}</GroupLink>}>
            {plan.tasks.length ? (
              <GroupRows>
                {plan.tasks.map((task) => (
                  <StudyTaskRow key={task.id} task={task} round />
                ))}
                {plan.overdue > 0 && (
                  <Link href="/estudios/plan" className="flex min-h-12 items-center gap-2 text-[13px] font-bold text-acc">
                    <Icon name="repeat" size={15} />
                    {plan.overdue} {plan.overdue === 1 ? "tarea atrasada" : "tareas atrasadas"}: reorganizar
                  </Link>
                )}
              </GroupRows>
            ) : (
              <p className="px-4 py-4 text-sm text-muted">
                No hay tareas del plan para hoy.{" "}
                <Link href="/estudios/plan" className="font-bold text-acc">
                  Pide a Claude tu plan de exámenes
                </Link>
                .
              </p>
            )}
          </Group>

          {!plan.tasks.length && priority.length > 0 && (
            <Group title="Toca estudiar">
              <GroupRows>
                {priority.map((topic) => (
                  <Row
                    key={topic.id}
                    large
                    href={`/estudios/asignatura/${topic.subject_id}`}
                    title={topic.title}
                    subtitle={`${topic.subjectName} · dominio ${topic.mastery}/5`}
                    trailing={<Chip tone={topic.examDays <= 14 ? "acc" : "mut"}>{topic.examDays} d</Chip>}
                  />
                ))}
              </GroupRows>
            </Group>
          )}

          <Group title="Agenda" aside={<AddAgendaSheet today={today} />}>
            {agenda.length ? (
              <GroupRows>
                <AgendaRows items={agenda} now={now} />
              </GroupRows>
            ) : (
              <p className="px-4 py-4 text-sm text-muted">Nada con hora para hoy. Añade bloques de estudio, grabación o gym.</p>
            )}
          </Group>

          {gymToday && (
            <Group title="Gym" aside={<GroupLink href="/gym">Ver</GroupLink>}>
              <GroupRows>
                <Row
                  large
                  href={gym.active ? `/gym/entreno/${gym.active.id}` : "/gym"}
                  leading={<IconBadge icon="gym" tone="gym" />}
                  title={gym.active ? "Entreno en curso" : gym.routines.map((r) => r.name).join(" y ")}
                  subtitle={gym.active ? "Sigue donde lo dejaste" : plural(gym.routines.reduce((n, r) => n + r.items.length, 0), "ejercicio")}
                />
              </GroupRows>
            </Group>
          )}

          {contentNext && (
            <Group title="Contenido" aside={<GroupLink href="/contenido">Ver</GroupLink>}>
              <GroupRows>
                {content.today.map((item) => (
                  <TaskRow key={`${item.video.id}-${item.task.key}`} item={item} prefix="Hoy" />
                ))}
                {content.tomorrow.map((item) => (
                  <TaskRow key={`${item.video.id}-${item.task.key}`} item={item} prefix="Mañana" />
                ))}
              </GroupRows>
            </Group>
          )}
        </div>

        <div>
          <WeekStrip week={week} today={today} card className="hidden lg:grid" />

          <Group title="Hábitos" aside={<GroupLink href="/habitos">{habits.length ? `${habitsDone} de ${habits.length}` : "Crear"}</GroupLink>}>
            {habits.length ? (
              <>
                <div className="grid grid-cols-4 gap-y-4 px-2 py-4">
                  {habits.map((habit) => (
                    <ActionButton
                      key={habit.id}
                      action={toggleHabit.bind(null, habit.id, today, !habit.done)}
                      pressed={habit.done}
                      className="flex flex-col items-center gap-2 px-1"
                    >
                      <span
                        className={cn(
                          "grid size-11 place-items-center rounded-full border-2",
                          habit.done ? "border-accent bg-accent text-ink" : "border-line text-transparent",
                        )}
                      >
                        <Icon name="check" size={20} />
                      </span>
                      <span className="line-clamp-2 text-center text-xs leading-tight font-bold">{habit.name}</span>
                    </ActionButton>
                  ))}
                </div>
                <Link href="/habitos" className="flex min-h-14 items-center gap-3 border-t border-line py-2 pr-3.5 pl-4">
                  <IconBadge icon="flame" tone="work" className="size-9" />
                  <span className="flex-1 text-[15px] font-bold">Racha</span>
                  <span className="text-[15px] font-extrabold">{`${streak} ${streak === 1 ? "día" : "días"}`}</span>
                  <Icon name="chevron-right" size={16} className="text-muted" />
                </Link>
              </>
            ) : (
              <div className="px-4">
                <EmptyState icon="flame" title="Sin hábitos todavía">
                  Crea tus hábitos diarios en <Link href="/habitos" className="text-acc">Hábitos</Link> y márcalos aquí cada día.
                </EmptyState>
              </div>
            )}
          </Group>

          {(freelance.pending.length > 0 || freelance.inProgress.length > 0) && (
            <Group title="Freelance" aside={<GroupLink href="/proyectos">Ver</GroupLink>}>
              <GroupRows>
                {freelance.pending.map((invoice) => (
                  <Row
                    key={invoice.id}
                    large
                    href="/proyectos/finanzas"
                    leading={<IconBadge icon="work" tone={INVOICE_STATUS[invoice.status].tone} />}
                    title={`${INVOICE_STATUS[invoice.status].label} · ${invoice.clientName}`}
                    subtitle={[invoice.number, invoice.due_date && `vence ${formatDay(invoice.due_date)}`].filter(Boolean).join(" · ")}
                    trailing={<span className="text-base font-extrabold">{formatMoney(invoice.amount)}</span>}
                  />
                ))}
                {freelance.inProgress.map((project) => (
                  <Row
                    key={project.id}
                    large
                    href={`/proyectos/proyecto/${project.id}`}
                    leading={<IconBadge icon="work" tone="work" />}
                    title={project.name}
                    subtitle={`En curso: ${project.doing.join(", ")}`}
                    trailing={
                      <span className="text-base font-extrabold">
                        {project.done}/{project.total}
                      </span>
                    }
                  />
                ))}
              </GroupRows>
            </Group>
          )}

          {goals.length > 0 && (
            <Group title="Objetivos del trimestre" aside={<GroupLink href="/objetivos">Ver</GroupLink>}>
              <GroupRows>
                {goals.map((goal) => (
                  <GoalProgress key={goal.id} goal={goal} />
                ))}
              </GroupRows>
            </Group>
          )}
        </div>
      </div>
    </>
  );
}
