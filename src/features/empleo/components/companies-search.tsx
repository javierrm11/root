"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { findCompanies } from "../companies-actions";

/**
 * «Buscar empresas»: consulta Google Places (puede tardar un poco) y guarda las empresas cercanas. El error (sin clave, Google
 * que responde mal, sin conexión) sale aquí mismo, en la pantalla, y no se guarda nada de esa pulsación. `total` son las
 * empresas guardadas: al volver con más, se dice cuántas son nuevas.
 */
export function CompaniesSearch({ total }: { total: number }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [before, setBefore] = useState<number | null>(null);

  function search() {
    setError(null);
    setBefore(null);
    startTransition(async () => {
      try {
        const result = await findCompanies();
        if (result?.error) return setError(result.error);
        setBefore(total);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Algo ha fallado");
      }
    });
  }

  const added = before === null ? 0 : total - before;

  return (
    <div className="mt-3">
      <Button variant="primary" wide disabled={pending} aria-busy={pending} onClick={search}>
        {pending ? "Buscando…" : "Buscar empresas"}
      </Button>
      {pending && <p className="mt-2 text-[13px] text-muted">Consultando Google: puede tardar un poco.</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-content">
          {error}
        </p>
      )}
      {before !== null && !error && (
        <p role="status" className="mt-2 text-[13px] font-semibold text-muted">
          {added > 0 ? `Búsqueda terminada: ${added} ${added === 1 ? "empresa nueva" : "empresas nuevas"}.` : "Búsqueda terminada."}
        </p>
      )}
    </div>
  );
}
