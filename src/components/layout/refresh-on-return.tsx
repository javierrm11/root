"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Tiempo fuera de la app a partir del cual, al volver, se piden los datos de nuevo. */
const AWAY_MS = 60_000;
/** Tras pedirle algo a Claude, durante este rato se refresca cada vez que vuelves. */
const WAITING_MS = 15 * 60_000;

let askedAt = 0;
/** Lo llama «Abrir en Claude»: se espera un resultado. */
export function markAskedClaude() {
  askedAt = Date.now();
}

/**
 * Al volver a la app tras un rato fuera (otra app, pantalla bloqueada…), refresca los datos.
 * Así lo que haya cambiado Claude por MCP aparece aunque las páginas estén en la caché del navegador.
 * En el ordenador, volver de Claude de escritorio solo cambia el foco de la ventana.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt = 0;
    const waiting = () => askedAt > 0 && Date.now() - askedAt < WAITING_MS;
    const onChange = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (waiting() || (hiddenAt && Date.now() - hiddenAt > AWAY_MS)) router.refresh();
    };
    const onFocus = () => {
      if (waiting()) router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);
  return null;
}
