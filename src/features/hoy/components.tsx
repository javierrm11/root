import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { ChoicePills, Field, FieldRow, Input, Textarea } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconBadge, TimelineItem } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { AGENDA_CATEGORIES, CALENDAR_AREAS, INBOX_KINDS, toOptions, type AgendaCategory } from "@/lib/constants";
import { formatLongDay, formatTime } from "@/lib/dates";
import type { AgendaItem } from "@/lib/types";
import { deleteRow, setFlag } from "@/features/common/actions";
import { createAgendaItem, createInboxItem } from "./actions";
import type { getToday } from "./queries";

const WEEK_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];

/** La semana con un punto por área y cada día enlazado al calendario. Con `card`, dentro de una tarjeta. */
export function WeekStrip({ week, today, card, className }: { week: Awaited<ReturnType<typeof getToday>>["week"]; today: string; card?: boolean; className?: string }) {
  return (
    <section
      aria-label="Esta semana"
      className={cn("grid grid-cols-7 gap-1 text-center", card && "rounded-[22px] bg-surface px-2.5 py-3.5 shadow-[var(--shadow)]", className)}
    >
      {week.map(({ day, areas }, i) => (
        <Link key={day} href={`/calendario?dia=${day}`} className="flex flex-col items-center gap-1 py-0.5" aria-label={formatLongDay(day)}>
          <span className="text-xs font-bold text-muted">{WEEK_LETTERS[i]}</span>
          <span
            className={cn(
              "grid place-items-center",
              card ? "size-9 rounded-xl text-[15px]" : "size-10 rounded-[14px] text-base",
              day === today ? "bg-accent font-extrabold text-ink" : "font-bold",
              day < today && "text-muted",
            )}
          >
            {Number(day.slice(8))}
          </span>
          <span className="flex h-1.5 gap-0.5">
            {areas.slice(0, 3).map((a) => (
              <span key={a} className={cn("size-1.5 rounded-full bg-[var(--c)]", `tone-${CALENDAR_AREAS[a].tone}`)} />
            ))}
          </span>
        </Link>
      ))}
    </section>
  );
}

const AGENDA_ICONS: Record<AgendaCategory, IconName> = { estudio: "book", contenido: "video", gym: "gym", freelance: "work", personal: "calendar" };

/** Agenda del día para una lista agrupada: icono del área, título, hora y categoría. Tocar un bloque lo marca como hecho. */
export function AgendaRows({ items, now }: { items: AgendaItem[]; now: string }) {
  return (
    <>
      {items.map((item) => {
        const start = formatTime(item.start_time);
        const end = formatTime(item.end_time);
        const isNow = Boolean(start && end && start <= now && now < end && !item.done);
        const category = AGENDA_CATEGORIES[item.category];
        return (
          <div key={item.id} className="flex min-h-14 items-center gap-1">
            <ActionButton
              action={setFlag.bind(null, "agenda_items", item.id, !item.done)}
              pressed={item.done}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left"
            >
              <IconBadge icon={AGENDA_ICONS[item.category]} tone={category.tone} className={cn(isNow && "ring-2 ring-[var(--c)]")} />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-base leading-snug font-bold", isNow && "text-acc", item.done && "text-muted line-through")}>{item.title}</span>
                <span className="block text-[13px] leading-snug font-semibold text-muted">
                  {[start && (end ? `${start}–${end}` : start), category.label, item.notes].filter(Boolean).join(" · ")}
                </span>
              </span>
            </ActionButton>
            <ActionButton
              action={deleteRow.bind(null, "agenda_items", item.id)}
              confirm="¿Quitar este bloque de la agenda?"
              label="Quitar bloque"
              className="grid size-10 shrink-0 place-items-center text-muted"
            >
              <Icon name="x" size={15} />
            </ActionButton>
          </div>
        );
      })}
    </>
  );
}

/** Formulario para añadir un bloque a la agenda. */
export function AddAgendaSheet({ today }: { today: string }) {
  return (
    <FormSheet title="Nuevo bloque" trigger={{ label: "Añadir" }} action={createAgendaItem}>
      <Field label="Qué vas a hacer">
        <Input name="title" required placeholder="Programación · T4 Funciones" />
      </Field>
      <Field label="Día">
        <Input name="day" type="date" defaultValue={today} required />
      </Field>
      <FieldRow>
        <Field label="Empieza">
          <Input name="start_time" type="time" />
        </Field>
        <Field label="Termina">
          <Input name="end_time" type="time" />
        </Field>
      </FieldRow>
      <ChoicePills label="Categoría" name="category" options={toOptions(AGENDA_CATEGORIES)} defaultValue="estudio" />
      <Field label="Notas">
        <Input name="notes" placeholder="Opcional" />
      </Field>
    </FormSheet>
  );
}

/** Agenda del día en formato timeline. Tocar un bloque lo marca como hecho. */
export function AgendaTimeline({ items, now }: { items: AgendaItem[]; now: string }) {
  return (
    <div className="flex flex-col">
      {items.map((item) => {
        const start = formatTime(item.start_time);
        const end = formatTime(item.end_time);
        const isNow = Boolean(start && end && start <= now && now < end && !item.done);
        const category = AGENDA_CATEGORIES[item.category];
        return (
          <TimelineItem
            key={item.id}
            time={start || "—"}
            until={end}
            tone={category.tone}
            now={isNow}
            trailing={
              <ActionButton
                action={deleteRow.bind(null, "agenda_items", item.id)}
                confirm="¿Quitar este bloque de la agenda?"
                label="Quitar bloque"
                className="grid size-8 place-items-center text-muted"
              >
                <Icon name="x" size={15} />
              </ActionButton>
            }
          >
            <ActionButton action={setFlag.bind(null, "agenda_items", item.id, !item.done)} pressed={item.done} className="w-full text-left">
              <span className={cn("block text-sm font-semibold", isNow && "text-acc", item.done && "text-muted line-through")}>{item.title}</span>
              <span className="block text-[13px] text-muted">{[category.label, item.notes].filter(Boolean).join(" · ")}</span>
            </ActionButton>
          </TimelineItem>
        );
      })}
    </div>
  );
}

/**
 * Captura rápida, presente en toda la app: botón "+" flotante en el móvil
 * (placement="fab") o botón al pie del menú lateral en tablet y ordenador (placement="side").
 */
export function QuickCapture({ placement }: { placement: "fab" | "side" }) {
  const sheet = (
    <FormSheet title="Captura rápida" trigger={{ label: "Captura rápida", icon: "plus", variant: placement }} action={createInboxItem}>
      <Field label="Qué quieres apuntar">
        <Textarea name="content" required placeholder="Idea, tarea, nota… lo que tengas en la cabeza" className="min-h-28" />
      </Field>
      <ChoicePills label="Tipo" name="kind" options={toOptions(INBOX_KINDS)} defaultValue="tarea" />
      <p className="text-[13px] text-muted">Va a la bandeja de entrada y lo clasificas cuando quieras.</p>
    </FormSheet>
  );
  if (placement === "side") return sheet;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-inset)+72px)] z-30 mx-auto flex max-w-[480px] justify-end px-5 md:hidden">
      {sheet}
    </div>
  );
}
