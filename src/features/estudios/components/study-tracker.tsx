"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { todayISO } from "@/lib/dates";
import { BEAT_EVERY, countsNow, formatDuration } from "../time";
import { studyBeat } from "../time-actions";

const ACTIVITY = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/** El tema que está a la vista (TopicPanel marca el suyo con data-topic-id), o null. */
function visibleTopic() {
  const panel = [...document.querySelectorAll<HTMLElement>("[data-topic-id]")].find((el) => el.offsetParent !== null);
  return panel?.dataset.topicId ?? null;
}

/**
 * Cuenta lo que estudias mientras esta pantalla está a la vista y manda el tiempo cada 30 s y al salir.
 * Con `topicId` fijo, todo va a ese tema; sin él (la asignatura), al tema que estés viendo.
 */
export function StudyTracker({
  subjectId,
  topicId,
  todaySeconds,
  timerRunning,
  plain,
}: {
  subjectId: string;
  topicId?: string;
  /** Lo que ya llevabas hoy en esta asignatura al cargar. */
  todaySeconds: number;
  timerRunning: boolean;
  /** Solo el texto, para el pie de una pantalla. */
  plain?: boolean;
}) {
  const router = useRouter();
  const [counted, setCounted] = useState(0);

  useEffect(() => {
    let topic = topicId ?? visibleTopic();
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
      const next = topicId ?? visibleTopic();
      if (todayISO() !== day || next !== topic) {
        day = todayISO();
        restart();
        topic = next;
      }
      pending += delta;
      setCounted((c) => c + delta);
      if (pending >= BEAT_EVERY) flush();
    };

    const touched = () => {
      lastActivity = Date.now();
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
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(timer);
      ACTIVITY.forEach((name) => window.removeEventListener(name, touched, { capture: true }));
      document.removeEventListener("visibilitychange", hidden);
      flush();
      // Al salir, las demás pantallas deben ver el tiempo nuevo.
      if (sent) void sending.then(() => router.refresh());
    };
  }, [subjectId, topicId, timerRunning, router]);

  const text = timerRunning ? "Cronómetro en marcha" : `Hoy aquí: ${formatDuration(todaySeconds + Math.floor(counted))}`;
  if (plain) return <p className="text-[13px] font-bold text-muted">{text}</p>;
  return (
    <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-semibold text-muted">
      <Icon name="clock" size={14} />
      {text}
    </p>
  );
}
