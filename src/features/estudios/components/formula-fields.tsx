"use client";

import katex from "katex";
import { useEffect, useMemo, useRef, useState } from "react";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { TopicFormula } from "@/lib/types";
import { cleanFormula } from "../formula-input";

/**
 * Vista previa de la fórmula en vivo (KaTeX en el navegador). Si el LaTeX no vale, lo dice, pero la
 * fórmula se puede guardar igual. El HTML lo genera `katex` (escapa lo que escribe el usuario).
 */
export function FormulaPreview({ value }: { value: string }) {
  const latex = cleanFormula(value);
  const preview = useMemo(() => {
    if (!latex) return null;
    try {
      return { html: katex.renderToString(latex, { displayMode: true, throwOnError: true, strict: "ignore" }) };
    } catch {
      return { html: null };
    }
  }, [latex]);

  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <span className="text-[13px] font-semibold text-muted">Vista previa</span>
      <div className="min-h-16 overflow-x-auto rounded-xl bg-surface-2 px-3.5 py-3 text-center">
        {!preview && <p className="text-sm text-muted">Escribe la fórmula para verla aquí.</p>}
        {preview?.html === null && <p className="text-sm font-semibold text-content">No se entiende esta fórmula</p>}
        {preview?.html && <div dangerouslySetInnerHTML={{ __html: preview.html }} />}
      </div>
    </div>
  );
}

/**
 * Campos de la hoja de añadir y editar una fórmula (`title`, `formula`, `explanation`), con la vista previa debajo.
 * Los campos no están controlados: solo se lee la fórmula para la vista previa, y se vuelve a su valor al vaciar la hoja.
 */
export function FormulaFields({ formula }: { formula?: TopicFormula }) {
  const initial = formula?.formula ?? "";
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setValue(initial);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initial]);

  return (
    <>
      <Field label="Título">
        <Input name="title" required maxLength={120} defaultValue={formula?.title} placeholder="Teorema de Pitágoras" />
      </Field>
      <Field label="Fórmula (LaTeX)" hint="Escríbela en LaTeX, sin $. Ej.: \frac{a}{b}">
        <Textarea
          ref={ref}
          name="formula"
          required
          maxLength={2000}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          defaultValue={formula?.formula}
          onChange={(e) => setValue(e.target.value)}
          className="font-mono"
        />
      </Field>
      <Field label="Explicación (opcional)">
        <Textarea name="explanation" maxLength={600} defaultValue={formula?.explanation ?? ""} />
      </Field>
      <FormulaPreview value={value} />
    </>
  );
}
