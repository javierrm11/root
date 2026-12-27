"use client";

import { useEffect, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ChoicePills } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { ProgressBar, Section, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { useRefreshOnLeave } from "@/lib/use-refresh-on-leave";
import { finishPractice } from "../actions";
import { examClock } from "../logic";

/** Ejercicio de un examen con el Markdown ya pintado en el servidor. Sin solución ni criterios: nunca llegan al navegador. */
export type ExamItem = {
  id: string;
  question: ReactNode;
  hint: ReactNode | null;
};

/** Tiempos a elegir al empezar (minutos; 0 = sin cronómetro). */
const TIMES = [
  { value: "0", label: "Sin cronómetro" },
  { value: "30", label: "30 min" },
  { value: "60", label: "60 min" },
  { value: "90", label: "90 min" },
  { value: "120", label: "120 min" },
];

type Started = { inicio: number; minutos: number };

const storageKey = (setId: string) => `root:examen:${setId}`;
const CHANGED = "root:examen-changed";

/** La cuenta atrás es solo de pantalla: vive en el navegador, por tanda, y no se guarda en la base de datos. */
function readRaw(setId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(setId));
  } catch {
    return null;
  }
}

function parseStarted(raw: string | null | undefined): Started | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Started>;
    const { inicio, minutos } = value;
    if (typeof inicio !== "number" || !Number.isFinite(inicio) || typeof minutos !== "number" || !(minutos >= 0 && minutos <= 600)) return null;
    return { inicio, minutos };
  } catch {
    return null;
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGED, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGED, callback);
  };
}

/**
 * Examen en directo (spec 019): se hace en papel, así que aquí solo hay el enunciado, la pista y una cuenta atrás opcional.
 * Al llegar a cero avisa pero no corta nada. `done` (pintado en el servidor) es lo que se ve al terminar:
 * «Corregir con Claude», o la nota y los comentarios si ya está corregido.
 */
export function ExamLive({ setId, items, finished, done }: { setId: string; items: ExamItem[]; finished: boolean; done: ReactNode }) {
  // undefined = aún no se ha leído el navegador (en el servidor y en la hidratación): no se pinta nada que dependa de ello.
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => readRaw(setId),
    () => undefined,
  );
  const [local, setLocal] = useState<Started | null>(null);
  const started = parseStarted(raw) ?? local;
  const [isFinished, setFinished] = useState(finished);
  const [index, setIndex] = useState(0);
  const [hintOpen, setHintOpen] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const markChanged = useRefreshOnLeave();

  const timed = Boolean(started && started.minutos > 0 && !isFinished);
  useEffect(() => {
    if (!timed) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [timed]);

  if (isFinished) return <>{done}</>;
  if (raw === undefined) return <Skeleton lines={3} />;

  if (!started) {
    function start(e: FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const minutos = Number(new FormData(e.currentTarget).get("tiempo")) || 0;
      const value: Started = { inicio: Date.now(), minutos };
      setLocal(value);
      setNow(value.inicio);
      try {
        window.localStorage.setItem(storageKey(setId), JSON.stringify(value));
        window.dispatchEvent(new Event(CHANGED));
      } catch {
        // Sin almacenamiento (modo privado): la cuenta atrás sigue mientras no se recargue.
      }
    }

    return (
      <form onSubmit={start}>
        <Section title="Antes de empezar">
          <div className="flex flex-col gap-5">
            <p className="text-[15px]">{plural(items.length, "ejercicio")} · en papel, sin solución</p>
            <p className="text-[13px] text-muted">
              Solo tienes el enunciado y la pista. Al terminar, Claude lo corrige con las fotos que le pases.
            </p>
            <ChoicePills label="Tiempo" name="tiempo" options={TIMES} defaultValue="0" />
            <Button type="submit" wide icon="play">
              Empezar examen
            </Button>
          </div>
        </Section>
      </form>
    );
  }

  const clock = started.minutos > 0 ? (now === null ? null : examClock(started.inicio, started.minutos, now)) : null;
  const item = items[index];
  const isLast = index === items.length - 1;

  function finish() {
    if (!window.confirm("¿Terminar el examen? Después podrás pedirle a Claude que lo corrija.")) return;
    startTransition(async () => {
      const result = await finishPractice(setId);
      if (result?.error) return window.alert(result.error);
      try {
        window.localStorage.removeItem(storageKey(setId));
      } catch {
        // Nada que limpiar.
      }
      markChanged();
      setFinished(true);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-muted">
            Ejercicio {index + 1} de {items.length}
          </span>
          {started.minutos > 0 && (
            <span role="timer" aria-label="Tiempo restante" className={cn("min-w-14 text-right text-[22px] leading-none font-extrabold tracking-[-0.02em] tabular-nums", clock?.acabado ? "text-work" : "text-fg")}>
              {clock?.texto ?? "\u00a0"}
            </span>
          )}
        </div>
        <ProgressBar value={((index + 1) / items.length) * 100} />
      </div>

      {started.minutos > 0 && (
        <div role="status">
          {clock?.acabado && <p className="tinted tone-work rounded-xl p-3.5 text-[15px] font-semibold">Se acabó el tiempo. Puedes seguir y terminar cuando quieras.</p>}
        </div>
      )}

      <div className="rounded-2xl bg-surface p-4">{item.question}</div>

      {item.hint && (
        <>
          <div>
            <Button variant="small" icon="lightbulb" onClick={() => setHintOpen((h) => ({ ...h, [item.id]: !h[item.id] }))} aria-expanded={Boolean(hintOpen[item.id])}>
              {hintOpen[item.id] ? "Ocultar pista" : "Pista"}
            </Button>
          </div>
          {hintOpen[item.id] && <div className="tinted tone-work rounded-xl p-3.5 text-fg">{item.hint}</div>}
        </>
      )}

      <div className="mt-2 flex items-center justify-between gap-2">
        <Button variant="ghost" icon="chevron-left" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Anterior
        </Button>
        {!isLast && (
          <Button onClick={() => setIndex(index + 1)}>
            Siguiente
            <Icon name="chevron-right" size={18} />
          </Button>
        )}
      </div>

      <Button variant={isLast ? "primary" : "outline"} wide onClick={finish} disabled={pending}>
        Terminar examen
      </Button>
    </div>
  );
}
