import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { stopTimer, startTimer } from "../time-actions";
import type { RunningTimer } from "../time-queries";
import { Elapsed } from "./study-timer";

/** El cronómetro en marcha, con su botón de parar. */
export function TimerCard({ timer, inverse }: { timer: RunningTimer; inverse?: boolean }) {
  return (
    // `inverse`: dentro de una cabecera que ya es de acento.
    <div className={cn("flex items-center gap-3 rounded-[22px] bg-accent p-4 text-ink", inverse ? "border-[1.5px] border-ink" : "mb-3.5")}>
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
export function StartTimerButton({
  subjectId,
  topicId,
  inverse,
  link,
}: {
  subjectId: string;
  topicId: string | null;
  inverse?: boolean;
  link?: boolean;
}) {
  return (
    <ActionButton
      action={startTimer.bind(null, subjectId, topicId)}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl text-sm font-bold",
        link ? "min-h-9 text-[13px] text-acc" : inverse ? "bg-ink px-[18px] font-extrabold text-accent" : "bg-surface-2 px-4",
      )}
    >
      {!inverse && !link && <Icon name="play" size={16} />}
      Empezar a estudiar
    </ActionButton>
  );
}
