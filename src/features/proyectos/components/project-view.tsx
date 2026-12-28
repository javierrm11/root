import { screenCache } from "@/lib/cache";
import { ActionButton } from "@/components/ui/action-button";
import { CoverArt } from "@/components/ui/cover-art";
import { FormSheet } from "@/components/ui/form-sheet";
import { Icon } from "@/components/ui/icon";
import { Chip, Columns, Row, RowList, Section, Stat, StatRow } from "@/components/ui/primitives";
import { PROJECT_STATUS } from "@/lib/constants";
import { formatDay } from "@/lib/dates";
import { formatHours, formatMoney, formatPerHour } from "@/lib/format";
import { addFeature, deleteProject, saveProject } from "../actions";
import { getProjectDetail } from "../queries";
import { FeatureBoard } from "./feature-board";
import { FeatureFields, ProjectFields } from "./fields";
import { AddInvoiceSheet, InvoiceRow, LogHoursSheet, TimeEntryRow } from "./rows";

/** La ficha de un proyecto, igual en Proyectos y en Empresa. */
export async function ProjectView({ id }: { id: string }) {
  "use cache: private";
  screenCache();
  const { userId, today, clients, project, coverUrl, features, entries, invoices, activeProjects } = await getProjectDetail(id);
  const status = PROJECT_STATUS[project.status];
  const business = project.scope === "empresa";
  // En lo personal, el dinero solo sale si el proyecto ya lo tiene.
  const money = business || project.invoiced > 0;
  const dates = [project.start_date, project.end_date].filter((d): d is string => Boolean(d)).map(formatDay).join(" → ");
  const links = [
    ["Web", project.website],
    ["Repositorio", project.repo_url],
  ].filter((l): l is [string, string] => Boolean(l[1]));

  return (
    <>
      <CoverArt item={project} url={coverUrl} variant="banner" badge={status.label} />

      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em]">{project.name}</h1>
          <p className="mt-1 font-mono text-xs text-muted">{[business ? project.clientName : "Personal", dates].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex gap-2">
          <LogHoursSheet projects={activeProjects} projectId={project.id} today={today} trigger={{ label: "Apuntar horas", icon: "clock", variant: "icon" }} />
          <FormSheet
            title="Editar proyecto"
            trigger={{ label: "Editar proyecto", icon: "pencil", variant: "icon" }}
            action={saveProject.bind(null, project.id)}
            upload={{ userId, folder: "covers", accept: "image/*", label: "Cambiar foto de portada (opcional)" }}
          >
            <ProjectFields project={project} clients={clients} />
          </FormSheet>
        </div>
      </div>

      <div className="mt-5">
        <StatRow>
          {business && <Stat value={formatPerHour(project.perHour)} label="€/hora real" accent />}
          <Stat value={formatHours(project.hours)} label="Trabajadas" accent={!business} />
          <Stat value={`${project.done}/${project.total}`} label="Features" />
          {!business && <Stat value={project.total - project.done} label="Pendientes" />}
        </StatRow>
      </div>

      <Columns>
      <div>
      <Section title="Ficha" aside={<Chip tone={status.tone}>{status.label}</Chip>}>
        {project.description && <p className="mb-3 text-[15px] leading-relaxed">{project.description}</p>}
        {project.tech.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {project.tech.map((t) => (
              <Chip key={t} tone="study">
                {t}
              </Chip>
            ))}
          </div>
        )}
        <RowList>
          {project.budget !== null && <Row title="Presupuesto" trailing={<span className="font-mono text-sm font-semibold">{formatMoney(Number(project.budget))}</span>} />}
          {money && <Row title="Facturado" trailing={<span className="font-mono text-sm font-semibold">{formatMoney(project.invoiced)}</span>} />}
          {links.map(([label, url]) => (
            <a key={label} href={url} target="_blank" rel="noreferrer" className="block">
              <Row title={label} subtitle={url.replace(/^https?:\/\//, "")} trailing={<Icon name="chevron-right" size={18} className="text-muted" />} />
            </a>
          ))}
        </RowList>
      </Section>

      <Section
        title="Features"
        aside={
          <FormSheet title="Nueva feature" trigger={{ label: "Añadir" }} action={addFeature.bind(null, project.id)}>
            <FeatureFields />
          </FormSheet>
        }
      >
        <FeatureBoard features={features} />
      </Section>

      </div>
      <div>
      <Section
        title="Horas"
        aside={<LogHoursSheet projects={activeProjects} projectId={project.id} today={today} trigger={{ label: "Apuntar" }} />}
      >
        {entries.length ? (
          <div className="divide-y divide-line">
            {entries.map((entry) => (
              <TimeEntryRow key={entry.id} entry={entry} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">{business ? "Apunta las horas al terminar cada sesión para saber tu €/hora real." : "Apunta las horas al terminar cada sesión."}</p>
        )}
      </Section>

      {money && (
        <Section
          title="Facturas"
          aside={<AddInvoiceSheet clients={clients} projects={activeProjects} defaults={{ client_id: project.client_id, project_id: project.id }} today={today} />}
        >
          {invoices.length ? (
            <div className="divide-y divide-line">
              {invoices.map((invoice) => (
                <InvoiceRow key={invoice.id} invoice={invoice} clients={clients} projects={activeProjects} today={today} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Sin facturas registradas para este proyecto.</p>
          )}
        </Section>
      )}
      </div>
      </Columns>

      <div className="mt-6 flex justify-center">
        <ActionButton
          action={deleteProject.bind(null, project.id)}
          confirm={`¿Borrar «${project.name}» con sus features y horas?`}
          className="min-h-11 text-[13px] font-semibold text-muted"
        >
          Borrar proyecto
        </ActionButton>
      </div>
    </>
  );
}
