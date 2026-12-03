"use client";

// Asignatura y «Temas que entran» de un examen (spec 010). Las pastillas siguen a la asignatura
// elegida: al cambiarla salen los temas de la nueva y se pierden las marcas.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ChoicePills, Field, Select } from "@/components/ui/field";

export type ExamTopicOption = { id: string; subject_id: string; title: string };

/**
 * Si el selector está dentro de un sheet (<dialog>), dice si está abierto. Las pastillas solo se
 * pintan con el sheet abierto: así los títulos de los temas no se cuelan en el texto de la tarjeta
 * que lo contiene (la fila del examen enseña sus temas) y las marcas se pierden al cerrarlo.
 */
function useDialogOpen(dialog: HTMLDialogElement | null | undefined) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!dialog) return () => {};
      const observer = new MutationObserver(onChange);
      observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
      return () => observer.disconnect();
    },
    [dialog],
  );
  // undefined: aún sin montar · null: no está en un sheet (siempre a la vista).
  return useSyncExternalStore(
    subscribe,
    () => (dialog === undefined ? false : dialog === null ? true : dialog.open),
    () => false,
  );
}

export function ExamTopicsPicker({
  subjects,
  subjectId,
  fixed,
  topics,
  defaultTopicIds = [],
}: {
  /** Asignaturas del desplegable (si no es fija). */
  subjects: Array<{ id: string; name: string }>;
  /** La asignatura fija o la del examen que se edita. */
  subjectId?: string;
  /** Asignatura fija: no hay desplegable. */
  fixed?: boolean;
  /** Temas de todas las asignaturas que se pueden elegir, en orden. */
  topics: ExamTopicOption[];
  /** Temas marcados al abrir (al editar). */
  defaultTopicIds?: string[];
}) {
  const initial = subjectId ?? "";
  const [choice, setChoice] = useState({ subject: initial, touched: false });
  const [dialog, setDialog] = useState<HTMLDialogElement | null | undefined>(undefined);
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const open = useDialogOpen(dialog);

  const attach = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setDialog(el.closest("dialog"));
    setForm(el.closest("form"));
  }, []);

  // Al vaciar el formulario (tras guardar), el desplegable vuelve a su valor inicial: el estado también.
  useEffect(() => {
    if (!form) return;
    const onReset = () => setChoice({ subject: initial, touched: false });
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [form, initial]);

  const subject = fixed ? initial : choice.subject;
  const options = topics.filter((t) => t.subject_id === subject);
  // Las marcas guardadas solo valen para la asignatura del examen y mientras no se cambie.
  const defaults = !choice.touched && subject === initial ? defaultTopicIds : [];

  return (
    <div ref={attach} className="contents">
      {fixed ? (
        <input type="hidden" name="subject_id" value={initial} />
      ) : (
        <Field label="Asignatura">
          <Select
            name="subject_id"
            required
            defaultValue={initial}
            placeholder="Elige asignatura"
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(e) => setChoice({ subject: e.target.value, touched: true })}
          />
        </Field>
      )}
      {open &&
        subject &&
        (options.length ? (
          <div className="flex flex-col gap-1.5">
            <ChoicePills
              key={subject}
              label="Temas que entran"
              name="topic_ids"
              multiple
              options={options.map((t) => ({ value: t.id, label: t.title }))}
              defaultValues={defaults}
            />
            <p className="text-xs text-muted">Sin marcar ninguno, entran todos</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[13px] font-semibold text-muted">Temas que entran</p>
            <p className="text-xs text-muted">Esta asignatura aún no tiene temas: entrarán todos los que añadas</p>
          </div>
        ))}
    </div>
  );
}
