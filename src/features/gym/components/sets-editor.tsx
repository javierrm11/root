"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { SET_KINDS, type SetKind } from "@/lib/constants";
import { Icon } from "@/components/ui/icon";
import { MAX_SETS } from "../logic";

export type SetDraft = { weight: string; reps: string; kind: SetKind };
type Row = SetDraft & { key: number };

const INPUT =
  "h-11 w-full rounded-xl bg-surface-2 px-2 text-center font-mono text-base outline-none placeholder:text-muted/60 focus:ring-2 focus:ring-acc";

/**
 * Editor de las series de un ejercicio dentro de una hoja (`FormSheet`).
 * Cada fila manda `set_kind`, `set_weight` y `set_reps` en el formulario; el servidor las lee con `readSetRows`.
 */
const draft = (sets: SetDraft[], from: number): Row[] => sets.map((s, i) => ({ ...s, key: from + i }));

export function SetsEditor({ defaultSets }: { defaultSets: SetDraft[] }) {
  // `next` da una clave nueva a cada fila, para que React no mezcle filas al quitar o reiniciar.
  const [{ rows }, setState] = useState(() => ({ rows: draft(defaultSets, 0), next: defaultSets.length }));
  const root = useRef<HTMLFieldSetElement>(null);

  // FormSheet hace form.reset() al guardar: las series vuelven a las de partida.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const onReset = () => setState((s) => ({ rows: draft(defaultSets, s.next), next: s.next + defaultSets.length }));
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultSets]);

  const change = (key: number, patch: Partial<SetDraft>) => setState((s) => ({ ...s, rows: s.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const add = () =>
    setState((s) => {
      if (s.rows.length >= MAX_SETS) return s;
      const last = s.rows[s.rows.length - 1];
      return { rows: [...s.rows, { weight: last?.weight ?? "", reps: last?.reps ?? "8", kind: "normal", key: s.next }], next: s.next + 1 };
    });
  const remove = (key: number) => setState((s) => (s.rows.length > 1 ? { ...s, rows: s.rows.filter((r) => r.key !== key) } : s));

  return (
    <fieldset ref={root} className="flex flex-col gap-1">
      <legend className="mb-1.5 text-[13px] font-semibold text-muted">Series</legend>
      <div className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-2 pb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
        <span>Serie</span>
        <span className="text-center">Kg</span>
        <span className="text-center">Reps</span>
        <span />
      </div>
      {rows.map((row, i) => {
        const warm = row.kind === "calentamiento";
        return (
          <div key={row.key} className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-2">
            <input type="hidden" name="set_kind" value={row.kind} />
            <button
              type="button"
              aria-label={`Serie ${i + 1}: ${SET_KINDS[row.kind].label.toLowerCase()}. Tocar para cambiar el tipo`}
              onClick={() => change(row.key, { kind: warm ? "normal" : "calentamiento" })}
              className={cn(
                "grid size-10 place-items-center rounded-xl font-mono text-[13px] font-bold",
                warm ? "tinted tone-work" : "bg-surface-2 text-muted",
              )}
            >
              {warm ? "C" : i + 1}
            </button>
            <input
              name="set_weight"
              aria-label={`Kilos, serie ${i + 1}`}
              inputMode="decimal"
              placeholder="PC"
              value={row.weight}
              onChange={(e) => change(row.key, { weight: e.target.value })}
              className={INPUT}
            />
            <input
              name="set_reps"
              aria-label={`Repeticiones, serie ${i + 1}`}
              placeholder="8"
              value={row.reps}
              onChange={(e) => change(row.key, { reps: e.target.value })}
              className={INPUT}
            />
            <button
              type="button"
              aria-label={`Quitar serie ${i + 1}`}
              disabled={rows.length === 1}
              onClick={() => remove(row.key)}
              className="grid size-10 place-items-center rounded-xl text-muted disabled:opacity-30"
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={add}
        disabled={rows.length >= MAX_SETS}
        className="mt-1 flex min-h-11 items-center gap-1.5 self-start text-sm font-bold text-acc disabled:opacity-40"
      >
        <Icon name="plus" size={16} />
        Serie
      </button>
      <p className="text-[13px] text-muted">
        Kg vacío = peso corporal. Repeticiones: «10», «6-8» o «fallo». El número de la serie pasa a «C» (calentamiento) al tocarlo.
      </p>
    </fieldset>
  );
}
