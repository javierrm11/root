import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { stopTimer, startTimer } from "../time-actions";
import type { RunningTimer } from "../time-queries";
import { Elapsed } from "./study-timer";

/** El cronómetro en marcha, con su botón de parar. */
export function TimerCard({ timer }: { timer: RunningTimer }) {
  return (
    <div className="mb-3.5 flex items-center gap-3 rounded-[22px] bg-accent p-4 text-ink">
      <Icon name="clock" size={22} />
      <Link href={`/estudios/asignatura/${timer.subjectId}`} className="min-w-0 flex-1">
        <span className="block text-xs font-bold tracking-wide uppercase opacity-85">Estudiando</span>
        <span className="block truncate text-[15px] font-extrabold">{[timer.subjectName, timer.topicTitle].filter(Boolean).join(" · ")}</span>
        <span className="block text-xl font-extrabold">
          <Elapsed startedAt={timer.startedAt} />
        </span>
      </Link>
      <ActionButton action={stopTimer} className="min-h-11 rounded-2xl bg-surface px-4 text-sm font-bold text-fg">
        Parar
      </ActionButton>
    </div>
  );
}

/** Para estudiar fuera de la app (en papel). */
export function StartTimerButton({ subjectId, topicId }: { subjectId: string; topicId: string | null }) {
  return (
    <ActionButton
      action={startTimer.bind(null, subjectId, topicId)}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-surface-2 px-4 text-sm font-bold"
    >
      <Icon name="play" size={16} />
      Empezar a estudiar
    </ActionButton>
  );
}
