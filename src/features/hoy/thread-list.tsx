import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { ButtonLink } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import type { ActionResult } from "@/lib/actions";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/constants";
import type { ThreadEntry } from "./thread";

export type ThreadItem = ThreadEntry & {
  title: string;
  subtitle: string;
  tone: Tone;
  /** La pantalla de este elemento. */
  href?: string;
  /** Marcar o desmarcar. Sin ella, el nudo solo enseña el área. */
  toggle?: () => Promise<ActionResult>;
  /** Quitar (solo los bloques de la agenda). */
  remove?: () => Promise<ActionResult>;
  /** Botón que sale solo cuando es lo que toca. */
  cta?: string;
  icon: IconName;
};

/** El tallo: hora, nudo sobre la línea (que se pinta al hacerlo) y el elemento. */
export function ThreadList({ items, currentKey }: { items: ThreadItem[]; currentKey: string | null }) {
  return (
    <ol className="flex flex-col">
      {items.map((item, index) => {
        const current = item.key === currentKey;
        const knot = (
          <span
            className={cn(
              "grid size-[30px] place-items-center rounded-full border-[2.5px]",
              `tone-${item.tone}`,
              item.done ? "border-accent bg-accent text-ink" : "border-[var(--c)] bg-bg",
              !item.done && (item.toggle ? "text-transparent" : "text-[var(--c)]"),
            )}
          >
            <Icon name={item.done || item.toggle ? "check" : item.icon} size={15} />
          </span>
        );
        return (
          <li key={item.key} className="grid grid-cols-[44px_44px_minmax(0,1fr)]">
            <span className={cn("pt-3.5 text-[13px] font-bold tabular-nums", current ? "text-fg" : "text-muted")}>{current ? "Ahora" : item.time}</span>
            <div className="relative flex justify-center">
              <span
                aria-hidden
                className={cn("absolute top-0 w-[3px]", index === items.length - 1 ? "h-5" : "bottom-0", item.done ? "bg-accent" : "bg-line")}
              />
              {item.toggle ? (
                <ActionButton action={item.toggle} pressed={item.done} label={item.title} className="relative grid size-11 place-items-center">
                  {knot}
                </ActionButton>
              ) : (
                <span aria-hidden className="relative grid size-11 place-items-center">
                  {knot}
                </span>
              )}
            </div>
            <div className={cn("mb-1.5 flex items-start gap-1 rounded-2xl border py-2 pr-1 pl-2.5", current ? "border-accent bg-surface" : "border-transparent")}>
              <div className="min-w-0 flex-1">
                {item.href ? (
                  <Link href={item.href} className={cn("block text-[15px] leading-snug font-bold", item.done && "text-muted line-through")}>
                    {item.title}
                  </Link>
                ) : (
                  <span className={cn("block text-[15px] leading-snug font-bold", item.done && "text-muted line-through")}>{item.title}</span>
                )}
                <span className="mt-0.5 block text-[13px] leading-snug font-semibold text-muted">{item.subtitle}</span>
                {current && item.cta && item.href && (
                  <ButtonLink href={item.href} icon="play" className="mt-2.5 mb-1">
                    {item.cta}
                  </ButtonLink>
                )}
              </div>
              {item.remove && (
                <ActionButton action={item.remove} confirm="¿Quitar este bloque de la agenda?" label="Quitar bloque" className="grid size-10 shrink-0 place-items-center text-muted">
                  <Icon name="x" size={15} />
                </ActionButton>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
