import { ActionButton } from "@/components/ui/action-button";
import { buttonClass } from "@/components/ui/button";
import { FormSheet, type Trigger } from "@/components/ui/form-sheet";
import { EmptyState, IconBadge, Row, Section } from "@/components/ui/primitives";
import { formatShortDay, todayISO } from "@/lib/dates";
import { deleteResume, saveResume } from "../actions";
import { RESUME_FOLDER } from "../input";
import type { getResumeScreen } from "../queries";

type Screen = Awaited<ReturnType<typeof getResumeScreen>>;

/** «Tu CV»: sin él, subirlo; con él, verlo, cambiarlo o borrarlo. Solo hay uno. */
export function ResumeCard({ userId, resume }: Pick<Screen, "userId" | "resume">) {
  return (
    <Section title="Tu CV">
      {resume ? (
        <>
          <Row
            leading={<IconBadge icon="cv" tone="work" />}
            title={<span className="[overflow-wrap:anywhere]">{resume.fileName}</span>}
            subtitle={`Subido el ${formatShortDay(todayISO(new Date(resume.uploadedAt)))}`}
          />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {resume.url && (
              <a href={resume.url} target="_blank" rel="noreferrer" className={buttonClass()}>
                Ver
              </a>
            )}
            <UploadResume userId={userId} title="Cambiar CV" trigger={{ label: "Cambiar", variant: "ghost" }} />
            <ActionButton
              action={deleteResume}
              confirm="¿Borrar tu CV? Las recomendaciones se quedan."
              className={buttonClass({ variant: "ghost" })}
            >
              Borrar
            </ActionButton>
          </div>
        </>
      ) : (
        <>
          <EmptyState icon="cv" title="Aún no has subido tu CV">
            Súbelo en PDF para verlo aquí y pedirle a Claude que lo mejore, lo adapte a una oferta o te diga qué aprender.
          </EmptyState>
          <UploadResume userId={userId} title="Subir CV" trigger={{ label: "Subir CV", icon: "upload", variant: "primary", wide: true }} />
        </>
      )}
    </Section>
  );
}

function UploadResume({ userId, title, trigger }: { userId: string; title: string; trigger: Trigger }) {
  return (
    <FormSheet
      title={title}
      trigger={trigger}
      action={saveResume}
      upload={{ userId, folder: RESUME_FOLDER, accept: "application/pdf", required: true, label: "CV en PDF" }}
    />
  );
}
