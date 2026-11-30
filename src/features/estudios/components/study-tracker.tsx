"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { todayISO } from "@/lib/dates";
import { BEAT_EVERY, countsNow, formatDuration } from "../time";
import { studyBeat } from "../time-actions";

const ACTIVITY = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/** El último tema desplegado que sigue abierto (TopicItem marca sus <details> con data-topic-id). */
function openTopic(order: string[]) {
  const open = [...document.querySelectorAll<HTMLDetailsElement>("details[data-topic-id][open]")]
    .filter((d) => d.offsetParent !== null)
    .map((d) => d.dataset.topicId!);
  return [...order].reverse().find((id) => open.includes(id)) ?? open.at(-1) ?? null;
}

/**
 * Cuenta lo que estudias mientras esta pantalla está a la vista y manda el tiempo cada 30 s y al salir.
 * Con `topicId` fijo, todo va a ese tema; sin él (la asignatura), al tema que tengas desplegado.
 */
export function StudyTracker({
  subjectId,
  topicId,
  todaySeconds,
  timerRunning,
}: {
  subjectId: string;
  topicId?: string;
  /** Lo que ya llevabas hoy en esta asignatura al cargar. */
  todaySeconds: number;
  timerRunning: boolean;
}) {
  const router = useRouter();
  const [counted, setCounted] = useState(0);

  useEffect(() => {
    const order: string[] = [];
    let topic = topicId ?? openTopic(order);
    let session = crypto.randomUUID();
    let day = todayISO();
    let pending = 0;
    let lastTick = Date.now();
    let lastActivity = Date.now();
    let sending: Promise<unknown> = Promise.resolve();
    let sent = false;

    const flush = () => {
      const seconds = Math.floor(pending);
      if (seconds < 1) return;
      pending -= seconds;
      sent = true;
      const [id, target] = [session, topic];
      // En fila: cada latido suma sobre el anterior. Un fallo de red solo pierde ese trozo.
      sending = sending.then(() => studyBeat(id, subjectId, target, seconds)).catch(() => {});
    };
    /** Otro tema u otro día: lo contado se guarda y empieza un registro nuevo. */
    const restart = () => {
      flush();
      pending = 0;
      session = crypto.randomUUID();
    };

    const tick = () => {
      const now = Date.now();
      // Como mucho 2 s por paso: si iOS congela la app, ese hueco no cuenta.
      const delta = Math.min(2, (now - lastTick) / 1000);
      lastTick = now;
      if (!countsNow({ visible: document.visibilityState === "visible", idleMs: now - lastActivity, timerRunning })) return;
      if (todayISO() !== day) {
        day = todayISO();
        restart();
      }
      pending += delta;
      setCounted((c) => c + delta);
      if (pending >= BEAT_EVERY) flush();
    };

    const touched = () => {
      lastActivity = Date.now();
    };
    const toggled = (event: Event) => {
      const details = event.target as HTMLDetailsElement;
      if (topicId || !details.dataset?.topicId) return;
      if (details.open) order.push(details.dataset.topicId);
      const next = openTopic(order);
      if (next !== topic) {
        restart();
        topic = next;
      }
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
      else {
        lastTick = Date.now();
        touched();
      }
    };

    const timer = setInterval(tick, 1000);
    ACTIVITY.forEach((name) => window.addEventListener(name, touched, { passive: true, capture: true }));
    document.addEventListener("toggle", toggled, true);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(timer);
      ACTIVITY.forEach((name) => window.removeEventListener(name, touched, { capture: true }));
      document.removeEventListener("toggle", toggled, true);
      document.removeEventListener("visibilitychange", hidden);
      flush();
      // Al salir, las demás pantallas deben ver el tiempo nuevo.
      if (sent) void sending.then(() => router.refresh());
    };
  }, [subjectId, topicId, timerRunning, router]);

  return (
    <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-semibold text-muted">
      <Icon name="clock" size={14} />
      {timerRunning ? "Cronómetro en marcha" : `Hoy aquí: ${formatDuration(todaySeconds + Math.floor(counted))}`}
    </p>
  );
}
