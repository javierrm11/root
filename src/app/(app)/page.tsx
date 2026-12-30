import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { Suspense, type ReactNode } from "react";
import { MenuSheet } from "@/components/layout/menu-sheet";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Brote, type BroteMood } from "@/components/ui/brote";
import { Icon } from "@/components/ui/icon";
import { Chip, Group, GroupRows, IconBadge, Row, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { AGENDA_CATEGORIES, EXAM_KINDS, INVOICE_STATUS, STUDY_TASK_KINDS, VIDEO_FORMATS } from "@/lib/constants";
import { addDays, capitalize, formatDay, formatLongDay, formatTime } from "@/lib/dates";
import { formatMoney, plural } from "@/lib/format";
import { deleteRow, setFlag } from "@/features/common/actions";
import { toggleHabit } from "@/features/hoy/actions";
import { AddAgendaSheet, WeekStrip } from "@/features/hoy/components";
import { getToday } from "@/features/hoy/queries";
import { projectHref } from "@/features/proyectos/logic";
import { orderThread, videoTaskDone } from "@/features/hoy/thread";
import { ThreadList, type ThreadItem } from "@/features/hoy/thread-list";
import { TaskRow } from "@/features/contenido/components/task-row";
import { getVideoSlots } from "@/features/contenido/tiktok";
import { slotNotice } from "@/features/contenido/tiktok-logic";
import { toggleStudyTask } from "@/features/estudios/actions";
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

/** Todo lo del día, de cualquier área, como elementos del tallo. */
function threadItems({ today, agenda, habits, content, gym, plan }: Awaited<ReturnType<typeof getToday>>): ThreadItem[] {
  const planItems = plan.tasks.map(
    (task): ThreadItem => ({
      key: `plan-${task.id}`,
      kind: "plan",
      time: null,
      done: task.done,
      title: task.title,
      subtitle: [STUDY_TASK_KINDS[task.kind].label, task.subjectName].filter(Boolean).join(" · "),
      tone: "study",
      icon: "book",
      href: task.href,
      toggle: toggleStudyTask.bind(null, task.id, !task.done),
      cta: "Ir a estudiar",
    }),
  );
  const agendaItems = agenda.map((item): ThreadItem => {
    const end = formatTime(item.end_time) || null;
    const category = AGENDA_CATEGORIES[item.category];
    return {
      key: `agenda-${item.id}`,
      kind: "agenda",
      time: formatTime(item.start_time) || null,
      end,
      done: item.done,
      title: item.title,
      subtitle: [end && `Hasta las ${end}`, category.label, item.notes].filter(Boolean).join(" · "),
      tone: category.tone ?? "mut",
      icon: "calendar",
      toggle: setFlag.bind(null, "agenda_items", item.id, !item.done),
      remove: deleteRow.bind(null, "agenda_items", item.id),
    };
  });
  const videoItems = content.today.map(({ video, task }): ThreadItem => ({
    key: `video-${video.id}-${task.key}`,
    kind: "content",
    time: task.key === "publish_date" ? formatTime(video.publish_time) || null : null,
    done: videoTaskDone(task.key, video.stage),
    title: `${task.label} · ${video.title}`,
    subtitle: `Hoy · ${VIDEO_FORMATS[video.format].label}`,
    tone: "content",
    icon: "video",
    href: `/contenido/video/${video.id}`,
    cta: "Abrir el guion",
  }));
  const gymItems: ThreadItem[] = gym.active
    ? [
        {
          key: `gym-${gym.active.id}`,
          kind: "gym",
          time: null,
          done: false,
          title: "Entreno en curso",
          subtitle: "Gym · sigue donde lo dejaste",
          tone: "gym",
          icon: "gym",
          href: `/gym/entreno/${gym.active.id}`,
          cta: "Seguir entrenando",
        },
      ]
    : gym.routines.map((routine) => ({
        key: `gym-${routine.id}`,
        kind: "gym",
        time: null,
        done: routine.lastDay === today,
        title: routine.name,
        subtitle: `Gym · ${plural(routine.items.length, "ejercicio")}`,
        tone: "gym",
        icon: "gym",
        href: "/gym",
        cta: "Ir al gym",
      }));
  const habitItems = habits.map(
    (habit): ThreadItem => ({
      key: `habit-${habit.id}`,
      kind: "habit",
      time: null,
      done: habit.done,
      title: habit.name,
      subtitle: "Hábito",
      tone: "acc",
      icon: "flame",
      toggle: toggleHabit.bind(null, habit.id, today, !habit.done),
    }),
  );
  return [...planItems, ...videoItems, ...agendaItems, ...gymItems, ...habitItems];
}

async function Today() {
  "use cache: private";
  screenCache();
  const [data, study, video] = await Promise.all([getToday(), getTimeToday(), getVideoSlots()]);
  const { today, now, habits, streak, nextExam, priority, freelance, content, goals, plan, unread, week } = data;
  const { items, currentKey } = orderThread(threadItems(data), now);
  // El vídeo de TikTok de hoy o de mañana, si falta elegir la idea o el guion.
  const videoNotices = video.slots.filter((s) => s.day <= addDays(today, 1)).flatMap((s) => slotNotice(s, today) ?? []);
  const pending = items.filter((i) => !i.done).length;
  const habitsDone = habits.filter((h) => h.done).length;
  const planDone = plan.tasks.filter((t) => t.done).length;

  const examLine = nextExam && (
    <>
      {nextExam.days === 1 ? "Queda" : "Quedan"} <strong className="font-extrabold text-fg">{plural(nextExam.days, "día")}</strong> para {nextExam.subjectName} ·{" "}
      {EXAM_KINDS[nextExam.kind].label}.
    </>
  );

  // La cabecera: cuánto queda, o cómo vas.
  let mood: BroteMood = "feliz";
  let headline = "Día tranquilo";
  let sub: ReactNode = examLine || "Aprovecha para adelantar algo o descansar.";
  if (pending) {
    headline = pending === 1 ? "Te queda 1 cosa" : `Te quedan ${pending} cosas`;
    sub = examLine;
  } else if (items.length) {
    mood = "celebra";
    headline = "¡Todo hecho!";
    sub = streak > 0 ? `Llevas ${streak} ${streak === 1 ? "día" : "días"} de racha.` : examLine;
  } else if (plan.overdue || nextExam) {
    mood = "piensa";
  }

  const footerLink = "flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-acc";

  return (
    <>
      <header className="flex items-center gap-3">
        <MenuSheet>
          <Brote size={48} mood={mood} label="Abrir menú" />
        </MenuSheet>
        <span className="hidden md:block">
          <Brote size={48} mood={mood} />
        </span>
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-muted">{capitalize(formatLongDay(today))}</p>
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

      <div data-brote className="mt-4">
        <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance md:text-5xl">{headline}</h1>
        {sub && <p className="mt-1.5 text-[15px] leading-snug font-medium text-muted">{sub}</p>}
      </div>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-9">
        <div>
          <WeekStrip week={week} today={today} className="lg:hidden" />

          {study.timer && (
            <div className="mt-5 [&>div]:mb-0">
              <TimerCard timer={study.timer} />
            </div>
          )}

          <section className="mt-5 lg:mt-0">
            <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
              <h2 className="text-[17px] font-extrabold tracking-[-0.01em]">Tu día</h2>
              <AddAgendaSheet today={today} />
            </div>
            {items.length ? (
              <ThreadList items={items} currentKey={currentKey} />
            ) : (
              <p className="rounded-[20px] bg-surface p-4 text-sm text-muted shadow-[var(--shadow)]">Nada para hoy. Añade un bloque o pide a Claude tu plan de exámenes.</p>
            )}
            <div className="mt-2 flex flex-wrap gap-x-5">
              <Link href="/estudios/plan" className={footerLink}>
                {plan.tasks.length ? `Plan: ${planDone} de ${plan.tasks.length}` : "Pedir el plan a Claude"}
              </Link>
              <Link href="/habitos" className={footerLink}>
                {habits.length ? `Hábitos: ${habitsDone} de ${habits.length}` : "Crear hábitos"}
              </Link>
              {habits.length > 0 && (
                <Link href="/habitos" className={footerLink}>
                  <Icon name="flame" size={15} />
                  Racha: {streak} {streak === 1 ? "día" : "días"}
                </Link>
              )}
              {plan.overdue > 0 && (
                <Link href="/estudios/plan" className={footerLink}>
                  <Icon name="repeat" size={15} />
                  {plan.overdue} {plan.overdue === 1 ? "tarea atrasada" : "tareas atrasadas"}: reorganizar
                </Link>
              )}
            </div>
          </section>
        </div>

        <div>
          <WeekStrip week={week} today={today} card className="hidden lg:grid" />

          {videoNotices.length > 0 && (
            <Group title="TikTok">
              <GroupRows>
                {videoNotices.map((notice) => (
                  <Row key={notice.title} large href={notice.url} leading={<IconBadge icon="video" tone="content" />} title={notice.title} subtitle={notice.body} />
                ))}
              </GroupRows>
            </Group>
          )}

          {nextExam && (
            <Link href="/estudios/examenes" className="mt-7 flex items-center gap-3 rounded-[20px] bg-surface p-4 shadow-[var(--shadow)] active:opacity-70">
              <IconBadge icon="book" tone="study" />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-muted">Próximo examen · dominio {nextExam.pct} %</span>
                <span className="block text-base leading-snug font-extrabold">
                  {nextExam.subjectName} · {EXAM_KINDS[nextExam.kind].label}
                </span>
              </span>
              <span className={cn("shrink-0 text-base font-extrabold", nextExam.days <= 7 && "text-acc")}>{plural(nextExam.days, "día")}</span>
            </Link>
          )}

          {study.seconds > 0 && (
            <Group>
              <GroupRows>
                <Row large href="/estudios/tiempo" leading={<IconBadge icon="clock" tone="study" />} title={`Hoy has estudiado ${formatDuration(study.seconds)}`} />
              </GroupRows>
            </Group>
          )}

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

          {content.tomorrow.length > 0 && (
            <Group title="Mañana" aside={<GroupLink href="/contenido">Ver</GroupLink>}>
              <GroupRows>
                {content.tomorrow.map((item) => (
                  <TaskRow key={`${item.video.id}-${item.task.key}`} item={item} prefix="Mañana" />
                ))}
              </GroupRows>
            </Group>
          )}

          {(freelance.pending.length > 0 || freelance.inProgress.length > 0) && (
            <Group
              title="En marcha"
              aside={<GroupLink href={freelance.pending.length || freelance.inProgress.some((p) => p.scope === "empresa") ? "/empresa" : "/proyectos"}>Ver</GroupLink>}
            >
              <GroupRows>
                {freelance.pending.map((invoice) => (
                  <Row
                    key={invoice.id}
                    large
                    href="/empresa/finanzas"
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
                    href={projectHref(project)}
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
