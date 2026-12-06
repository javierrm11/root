"use client";

import { useState, useSyncExternalStore } from "react";
import { markAskedClaude } from "@/components/layout/refresh-on-return";
import { ActionButton } from "@/components/ui/action-button";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import type { ClaudeRequest } from "@/lib/types";
import { deleteRow } from "@/features/common/actions";
import {
  MAX_EXTRA,
  buildPrompt,
  claudeUrl,
  cleanValues,
  describeRequest,
  deviceOf,
  isSavedKind,
  needsExtra,
  visibleFields,
  type AskContext,
  type AskKind,
  type AskValues,
} from "../ask";
import { saveRequest } from "../ask-actions";

/** Estilos del botón que van sin icono. */
const PLAIN: ButtonVariant[] = ["inverse", "inverseFill", "pill", "action"];

const noSubscribe = () => () => {};
const currentDevice = () => deviceOf(navigator.userAgent, navigator.maxTouchPoints);

/**
 * «Pedir a Claude»: eliges lo que quieres, se monta el mensaje y se abre Claude con él escrito.
 * Las peticiones de tipos, guías y tandas quedan en «Usados antes» (`saved`).
 */
export function AskClaude({
  kind,
  context,
  label,
  variant = "small",
  defaults,
  saved = [],
}: {
  kind: AskKind;
  context: AskContext;
  label: string;
  variant?: ButtonVariant;
  defaults?: AskValues;
  saved?: ClaudeRequest[];
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(() => cleanValues(kind, defaults));
  const [extra, setExtra] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const device = useSyncExternalStore(noSubscribe, currentDevice, () => "mobile" as const);

  const message = buildPrompt(kind, context, values, extra);
  const used = saved.filter((r) => r.kind === kind);
  // «Lo que quieras» (asignatura) o «Lo que escriba abajo» (cambios a una tanda) no tienen sentido vacíos.
  const empty = needsExtra(kind, values) && !extra.trim();

  function onOpen() {
    // Se copia siempre: si Claude no se abre o llega sin texto, basta con pegar.
    navigator.clipboard?.writeText(message).catch(() => {});
    markAskedClaude();
    setStatus("Mensaje copiado. En Claude, pulsa enviar (si sale vacío, pégalo).");
    if (isSavedKind(kind)) {
      saveRequest(kind, values, extra).then(
        (result) => result?.error && setStatus(result.error),
        () => setStatus("No se pudo guardar la petición, pero el mensaje está copiado."),
      );
    }
  }

  return (
    <>
      <Button variant={variant} icon={PLAIN.includes(variant) ? undefined : "sparkles"} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Pedir a Claude">
        {used.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="section-title">Usados antes</h3>
            <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
              {used.map((r) => (
                <li key={r.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      // Se mezcla con lo actual: lo que no se guarda (el modo del resumen) se queda como esté.
                      setValues((v) => cleanValues(kind, { ...v, ...r.options }));
                      setExtra(r.extra);
                    }}
                    className="min-h-11 flex-1 rounded-xl bg-surface-2 px-3 py-2 text-left text-[13px] font-semibold"
                  >
                    {describeRequest(kind, r.options, r.extra)}
                  </button>
                  <ActionButton
                    action={deleteRow.bind(null, "claude_requests", r.id)}
                    label="Borrar petición"
                    className="grid size-9 shrink-0 place-items-center text-muted"
                  >
                    <Icon name="x" size={15} />
                  </ActionButton>
                </li>
              ))}
            </ul>
          </div>
        )}

        {visibleFields(kind, context).map((field) => {
          const set = (value: string) => setValues((v) => ({ ...v, [field.name]: value }));
          return (
            <Field key={field.name} label={field.label}>
              {field.type === "select" ? (
                <Select options={field.options} value={values[field.name]} onChange={(e) => set(e.target.value)} />
              ) : (
                <Input
                  type={field.type}
                  placeholder={field.type === "text" ? field.placeholder : undefined}
                  value={values[field.name]}
                  onChange={(e) => set(e.target.value)}
                />
              )}
            </Field>
          );
        })}
        <Field label={needsExtra(kind, values) ? "Qué necesitas" : "Algo más (opcional)"}>
          <Textarea value={extra} maxLength={MAX_EXTRA} onChange={(e) => setExtra(e.target.value)} placeholder="Escríbelo con tus palabras" />
        </Field>

        <details>
          <summary className="flex min-h-11 items-center text-sm font-bold text-acc">Ver el mensaje</summary>
          <p className="rounded-xl bg-surface-2 p-3 text-[13px] whitespace-pre-wrap">{message}</p>
        </details>

        {empty ? (
          <p className="text-[13px] text-muted">Escribe lo que necesitas para abrir Claude.</p>
        ) : (
          <a
            href={claudeUrl(message, device)}
            target={device === "mobile" ? "_blank" : undefined}
            rel="noreferrer"
            onClick={onOpen}
            className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-[15px] font-bold text-ink"
          >
            <Icon name="sparkles" size={18} />
            Abrir en Claude
          </a>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton value={message} label="Copiar mensaje" />
          {device === "desktop" && !empty && (
            <a href={claudeUrl(message, "mobile")} target="_blank" rel="noreferrer" onClick={onOpen} className="text-[13px] font-bold text-acc">
              Abrir en la web
            </a>
          )}
        </div>
        {status && (
          <p role="status" className="text-[13px] text-muted">
            {status}
          </p>
        )}
      </Sheet>
    </>
  );
}
