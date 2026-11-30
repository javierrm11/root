"use client";

import { useSyncExternalStore } from "react";
import { timerSeconds } from "../time";

const subscribe = (onChange: () => void) => {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 1000) * 1000;

/** "0:05:09" corriendo desde `startedAt`. En el servidor no se lee la hora. */
export function Elapsed({ startedAt }: { startedAt: string }) {
  const current = useSyncExternalStore(subscribe, now, () => 0);
  const total = current ? timerSeconds(startedAt, current) : 0;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="font-mono tabular-nums" role="timer">
      {Math.floor(total / 3600)}:{pad(Math.floor((total % 3600) / 60))}:{pad(total % 60)}
    </span>
  );
}
