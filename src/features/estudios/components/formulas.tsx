import { ActionButton } from "@/components/ui/action-button";
import { iconButtonClass } from "@/components/ui/button";
import { FormSheet } from "@/components/ui/form-sheet";
import { Icon } from "@/components/ui/icon";
import { Markdown } from "@/components/ui/markdown";
import type { TopicFormula } from "@/lib/types";
import { deleteRow } from "@/features/common/actions";
import { addFormula, updateFormula } from "../actions";
import type { TopicDetail } from "../queries";
import { AskClaude } from "./ask-claude";
import { FormulaFields } from "./formula-fields";

export { FormulaFields, FormulaPreview } from "./formula-fields";

/** La fórmula como bloque `$$…$$` de KaTeX (sin líneas en blanco, que cortarían el bloque). */
const asBlock = (latex: string) => `$$\n${latex.replace(/\n\s*\n/g, "\n")}\n$$`;

function FormulaCard({ formula }: { formula: TopicFormula }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-line p-3.5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 pt-2.5 text-[15px] leading-tight font-extrabold break-words">{formula.title}</h3>
        <div className="flex shrink-0 gap-2">
          {/* La clave incluye lo guardado: si Claude la corrige mientras tanto, la hoja sale con lo nuevo. */}
          <FormSheet
            key={`${formula.id}:${formula.title}:${formula.formula}:${formula.explanation ?? ""}`}
            title="Editar fórmula"
            trigger={{ label: "Editar", icon: "pencil", variant: "icon" }}
            action={updateFormula.bind(null, formula.id)}
          >
            <FormulaFields formula={formula} />
          </FormSheet>
          <ActionButton
            action={deleteRow.bind(null, "topic_formulas", formula.id)}
            confirm={`¿Borrar «${formula.title}»?`}
            label="Borrar"
            className={iconButtonClass()}
          >
            <Icon name="trash" size={20} />
          </ActionButton>
        </div>
      </div>
      <Markdown>{asBlock(formula.formula)}</Markdown>
      {formula.explanation && <Markdown className="text-[13px] text-muted">{formula.explanation}</Markdown>}
    </li>
  );
}

/**
 * Pestaña «Fórmulas» del tema (spec 014): tarjetas con título, fórmula (KaTeX) y explicación. Las rellena Claude por
 * MCP o se añaden y editan a mano.
 */
export function TopicFormulas({ topic, subjectName }: { topic: TopicDetail; subjectName: string }) {
  const { formulas } = topic;
  const actions = (
    <div className="flex flex-wrap items-center gap-x-4">
      <AskClaude
        kind="formulas"
        label={formulas.length ? "Pedir más a Claude" : "Pedir a Claude"}
        variant="action"
        context={{ subject: subjectName, topic: topic.title, topicId: topic.id }}
      />
      <FormSheet
        title="Añadir fórmula"
        trigger={{ label: "Añadir fórmula", variant: "action" }}
        action={addFormula.bind(null, topic.id)}
      >
        <FormulaFields />
      </FormSheet>
    </div>
  );

  if (!formulas.length) {
    return (
      <div className="flex flex-col items-start">
        <p className="py-3 text-sm text-muted">
          Aún no hay fórmulas de este tema. Claude las saca de la teoría y los boletines del tema, o las añades tú a mano.
        </p>
        {topic.files.length === 0 && <p className="pb-3 text-sm font-semibold text-fg">Sube antes la teoría en Archivos: es de donde las saca Claude.</p>}
        {actions}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {actions}
      <ul className="flex flex-col gap-3">
        {formulas.map((formula) => (
          <FormulaCard key={formula.id} formula={formula} />
        ))}
      </ul>
    </div>
  );
}
