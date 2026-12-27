"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TabItem = { id: string; label: ReactNode; panel: ReactNode };

const LIST = {
  /** Control segmentado (las secciones de una pantalla). */
  segmented: "gap-1 rounded-full bg-surface p-[5px] shadow-[var(--shadow)]",
  /** Pastillas para elegir un elemento de una lista (los temas). */
  chips: "gap-2 pt-0.5",
  /** Pestañas subrayadas (apartados dentro de una tarjeta). */
  underline: "gap-3 border-b border-line md:gap-5",
};

const TAB = {
  segmented: (on: boolean) => cn("flex-[1_0_auto] rounded-full px-4 text-sm font-extrabold", on ? "tinted tone-acc" : "text-muted"),
  chips: (on: boolean) => cn("max-w-[220px] shrink-0 truncate rounded-full border-[1.5px] px-[18px] text-sm font-bold", on ? "border-fg bg-fg text-bg" : "border-line bg-surface text-fg"),
  underline: (on: boolean) => cn("-mb-px shrink-0 border-b-[3px] text-[13px] font-extrabold md:text-sm", on ? "border-accent text-fg" : "border-transparent text-muted"),
};

/**
 * Pestañas en el cliente con el contenido ya pintado en el servidor. Los paneles ocultos siguen
 * montados (no pierden lo escrito) y la elección se mantiene tras guardar algo.
 */
export function Tabs({
  items,
  label,
  variant = "segmented",
  defaultId,
  className,
}: {
  items: TabItem[];
  label: string;
  variant?: keyof typeof LIST;
  defaultId?: string;
  className?: string;
}) {
  const base = useId();
  const [selected, setSelected] = useState(defaultId);
  const current = items.some((i) => i.id === selected) ? selected : items[0]?.id;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div role="tablist" aria-label={label} className={cn("flex overflow-x-auto [scrollbar-width:none]", LIST[variant], className)}>
        {items.map((item) => (
          <button
            key={item.id}
            id={`${base}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={item.id === current}
            aria-controls={`${base}-panel-${item.id}`}
            onClick={(event) => {
              setSelected(item.id);
              // Si la barra se desplaza (no caben todas), la pestaña elegida se centra; sin mover la página en vertical.
              if (variant === "underline") event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
            }}
            className={cn("min-h-11 whitespace-nowrap", TAB[variant](item.id === current))}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div key={item.id} id={`${base}-panel-${item.id}`} role="tabpanel" aria-labelledby={`${base}-tab-${item.id}`} hidden={item.id !== current}>
          {item.panel}
        </div>
      ))}
    </div>
  );
}
