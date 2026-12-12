import { ActionButton } from "@/components/ui/action-button";
import { CheckRow } from "@/components/ui/check-row";
import { ChoicePills, Field, Input } from "@/components/ui/field";
import { FormSheet } from "@/components/ui/form-sheet";
import { Icon } from "@/components/ui/icon";
import { InlineAdd } from "@/components/ui/inline-add";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { Markdown } from "@/components/ui/markdown";
import { FILE_KINDS, FILE_STATUS, toOptions } from "@/lib/constants";
import { setFlag } from "@/features/common/actions";
import { addContent, addStudyFile, cycleFileStatus, deleteStudyFile, deleteTopic, rereadStudyFile, resetMastery, setMastery } from "../actions";
import { MAX_MASTERY, masteryBreakdownLabel, type MasteryBreakdown } from "../logic";
import type { StudyFileMeta, TopicDetail } from "../queries";
import { ExerciseTypes } from "./exercise-types";
import { TopicFormulas } from "./formulas";
import { formatDuration } from "../time";
import { StartTimerButton } from "./time";
import { AskClaude } from "./ask-claude";
import { formatShortDay, todayISO } from "@/lib/dates";
import type { ClaudeRequest } from "@/lib/types";

const ACCEPT_FILES = "application/pdf,image/*,.doc,.docx,.odt,.zip";

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Fila de archivo: abre el PDF, enseña su estado (o tipo) y permite borrarlo. */
export function FileRow({ file }: { file: StudyFileMeta & { url: string | null } }) {
  const kind = FILE_KINDS[file.kind];
  // Solo se avisa de los PDF a los que aún no se ha podido sacar el texto.
  const unread = file.mime_type === "application/pdf" && !file.content_source;
  return (
    <div className="flex min-h-14 items-center gap-3 border-b border-line">
      <a href={file.url ?? undefined} target="_blank" rel="noreferrer" title={formatSize(file.size_bytes)} className="min-w-0 flex-1 py-2">
        <span className="block truncate text-[15px] font-semibold">{file.name}</span>
      </a>
      {unread && (
        <ActionButton action={rereadStudyFile.bind(null, file.id)} label="Leer para Claude" className="grid size-9 shrink-0 place-items-center text-muted">
          <Icon name="repeat" size={15} />
        </ActionButton>
      )}
      {file.status ? (
        <ActionButton
          action={cycleFileStatus.bind(null, file.id, file.status)}
          label="Cambiar estado del boletín"
          className={cn("min-h-9 text-xs font-bold whitespace-nowrap text-[var(--c)]", `tone-${FILE_STATUS[file.status].tone}`)}
        >
          {FILE_STATUS[file.status].label}
        </ActionButton>
      ) : (
        <span className="text-xs font-bold whitespace-nowrap text-muted">{kind.label}</span>
      )}
      <ActionButton
        action={deleteStudyFile.bind(null, file.id)}
        confirm={`¿Borrar «${file.name}»?`}
        label="Borrar archivo"
        className="grid size-9 shrink-0 place-items-center text-muted"
      >
        <Icon name="trash" size={15} />
      </ActionButton>
    </div>
  );
}

/** Formulario de subida de archivos, reutilizado en "General" y en cada tema. */
export function UploadFileSheet({ subjectId, topicId, userId }: { subjectId: string; topicId: string | null; userId: string }) {
  return (
    <FormSheet
      title={topicId ? "Subir al tema" : "Subir a General"}
      trigger={{ label: topicId ? "Subir PDF o boletín" : "Subir archivo", variant: "action" }}
      action={addStudyFile.bind(null, subjectId, topicId)}
      upload={{ userId, folder: `subjects/${subjectId}`, accept: ACCEPT_FILES, required: true }}
      submitLabel="Subir"
    >
      {topicId && <ChoicePills label="Tipo" name="kind" options={toOptions(FILE_KINDS, ["teoria", "boletin", "otro"])} defaultValue="teoria" />}
      <Field label="Nombre (opcional)">
        <Input name="name" placeholder="Si lo dejas vacío, se usa el del archivo" />
      </Field>
    </FormSheet>
  );
}

/**
 * «Dominio 2/5 · auto» (o «· a mano») junto al título. Al abrirlo: en automático, el desglose
 * del cálculo; a mano, el calculado y «Volver a automático». Los puntos lo fijan a mano: desde
 * automático, al valor tocado; a mano, tocar el actual baja un nivel (para poder llegar a 0).
 */
function MasteryPicker({
  topicId,
  value,
  auto,
  computed,
  breakdown,
}: {
  topicId: string;
  value: number;
  auto: boolean;
  computed: number;
  breakdown: MasteryBreakdown;
}) {
  const detail = masteryBreakdownLabel(breakdown);
  return (
    <details className="text-right open:w-full">
      <summary className="flex min-h-9 cursor-pointer items-center justify-end text-[13px] font-bold text-muted">
        {`Dominio ${value}/${MAX_MASTERY} · ${auto ? "auto" : "a mano"}`}
      </summary>
      {auto ? (
        <p className="text-[13px] font-semibold text-muted">{detail || "Aún no hay datos para calcularlo"}</p>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-x-3">
          <span className="text-[13px] font-semibold text-muted">{`Calculado: ${computed}/${MAX_MASTERY}`}</span>
          <ActionButton action={resetMastery.bind(null, topicId)} className="min-h-11 text-sm font-extrabold text-acc">
            Volver a automático
          </ActionButton>
        </div>
      )}
      <div className="flex justify-end" role="group" aria-label={`Dominio ${value} de ${MAX_MASTERY}`}>
        {Array.from({ length: MAX_MASTERY }, (_, i) => {
          const level = i + 1;
          return (
            <ActionButton
              key={level}
              action={setMastery.bind(null, topicId, !auto && value === level ? level - 1 : level)}
              label={`Dominio ${level}`}
              pressed={level <= value}
              className="grid size-11 place-items-center"
            >
              <span className={cn("size-4 rounded-full", level <= value ? "bg-accent" : "bg-line")} />
            </ActionButton>
          );
        })}
      </div>
    </details>
  );
}

/**
 * Pestaña «Resumen» del tema: solo se lee (lo escribe Claude por MCP). Sin resumen, explica de
 * dónde sale y ofrece pedirlo; con él, la fecha, «Pedir cambios a Claude» y el Markdown con figuras.
 */
function TopicSummary({
  topic,
  subjectName,
  figures,
  requests,
}: {
  topic: TopicDetail;
  subjectName: string;
  figures: Record<string, string>;
  requests: ClaudeRequest[];
}) {
  const summary = topic.summary?.trim() ? topic.summary : null;
  const ask = (
    <AskClaude
      kind="summary"
      label={summary ? "Pedir cambios a Claude" : "Pedir a Claude"}
      variant="action"
      context={{ subject: subjectName, topic: topic.title, topicId: topic.id, hasSummary: Boolean(summary) }}
      saved={requests}
    />
  );

  if (!summary) {
    return (
      <div className="flex flex-col items-start">
        <p className="py-3 text-sm text-muted">
          Aún no hay resumen de este tema. Claude lo escribe leyendo la teoría y los boletines del tema, con ejemplos e imágenes si se los
          pides. Luego puedes pedirle que lo amplíe o lo rehaga.
        </p>
        {topic.files.length === 0 && <p className="pb-3 text-sm font-semibold text-fg">Sube antes la teoría en Archivos: es de donde lo saca Claude.</p>}
        <div className="flex min-h-12 items-center">{ask}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={cn("flex min-h-12 flex-wrap items-center gap-x-3", topic.summary_at ? "justify-between" : "justify-end")}>
        {/* Fecha guardada, no la hora actual: no necesita io(). */}
        {topic.summary_at && (
          <span className="text-[13px] font-semibold text-muted">{`Actualizado el ${formatShortDay(todayISO(new Date(topic.summary_at)))}`}</span>
        )}
        {ask}
      </div>
      <Markdown className="text-sm" figures={figures}>
        {summary}
      </Markdown>
    </div>
  );
}

/** Un tema: dominio y, en pestañas, sus archivos, tipos de ejercicio, contenidos, resumen y fórmulas. */
export function TopicPanel({
  topic,
  subjectId,
  subjectName,
  userId,
  seconds,
  canStart,
  requests,
  figures,
  defaultTab,
}: {
  topic: TopicDetail;
  subjectId: string;
  subjectName: string;
  userId: string;
  /** Tiempo estudiado en este tema. */
  seconds: number;
  /** Si no hay otro cronómetro en marcha. */
  canStart: boolean;
  requests: ClaudeRequest[];
  /** Figuras citadas en los resúmenes (id → URL firmada). */
  figures: Record<string, string>;
  /** Apartado que se abre al entrar (el enlace del aviso abre el resumen o las fórmulas); si no, «Tipos». */
  defaultTab?: "resumen" | "formulas";
}) {
  const types = <ExerciseTypes topic={topic} subjectName={subjectName} requests={requests} />;
  const files = (
    <div className="flex flex-col items-start">
      {topic.files.length ? (
        <div className="w-full">
          {topic.files.map((file) => (
            <FileRow key={file.id} file={file} />
          ))}
        </div>
      ) : (
        <p className="py-3 text-sm text-muted">Todavía no has subido nada a este tema.</p>
      )}
      <div className="flex min-h-12 items-center">
        <UploadFileSheet subjectId={subjectId} topicId={topic.id} userId={userId} />
      </div>
    </div>
  );
  const contents = (
    <div className="flex flex-col">
      {topic.contents.map((c) => (
        <div key={c.id} className="flex min-h-14 items-center border-b border-line">
          <CheckRow square done={c.done} label={c.title} action={setFlag.bind(null, "topic_contents", c.id, !c.done)} />
        </div>
      ))}
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center text-sm font-extrabold text-acc">Añadir contenido</summary>
        <InlineAdd action={addContent.bind(null, topic.id)} placeholder="Añadir contenido…" />
      </details>
    </div>
  );

  return (
    // data-topic-id: el contador de tiempo suma al tema que esté a la vista.
    <div data-topic-id={topic.id} className="flex flex-col gap-2">
      <div className="flex flex-col gap-4 rounded-[22px] bg-surface p-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 className="min-w-0 text-[22px] leading-tight font-extrabold">{topic.title}</h2>
          <MasteryPicker
            topicId={topic.id}
            value={topic.mastery}
            auto={topic.masteryAuto}
            computed={topic.masteryComputed}
            breakdown={topic.masteryBreakdown}
          />
        </div>

        <Tabs
          variant="underline"
          label={`Apartados de ${topic.title}`}
          items={[
            { id: "archivos", label: "Archivos", panel: files },
            { id: "tipos", label: "Tipos", panel: types },
            { id: "contenidos", label: "Contenidos", panel: contents },
            { id: "resumen", label: "Resumen", panel: <TopicSummary topic={topic} subjectName={subjectName} figures={figures} requests={requests} /> },
            { id: "formulas", label: "Fórmulas", panel: <TopicFormulas topic={topic} subjectName={subjectName} /> },
          ]}
          defaultId={defaultTab ?? "tipos"}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-[18px] text-[13px] font-semibold text-muted">
        {canStart ? <StartTimerButton subjectId={subjectId} topicId={topic.id} link /> : <span />}
        <span className="flex items-center gap-4">
          {seconds > 0 && <span>{formatDuration(seconds)} en este tema</span>}
          <ActionButton
            action={deleteTopic.bind(null, topic.id)}
            confirm={`¿Borrar el tema «${topic.title}» con sus archivos y contenidos?`}
            className="min-h-9 font-semibold"
          >
            Eliminar tema
          </ActionButton>
        </span>
      </div>
    </div>
  );
}
