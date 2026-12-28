import Link from "next/link";
import { screenCache } from "@/lib/cache";
import { CoverArt } from "@/components/ui/cover-art";
import { FormSheet } from "@/components/ui/form-sheet";
import { Chip, EmptyState, ProgressBar, Section, Stat, StatRow } from "@/components/ui/primitives";
import { PROJECT_STATUS, type Scope } from "@/lib/constants";
import { todayISO } from "@/lib/dates";
import { formatHours, formatPerHour } from "@/lib/format";
import { saveProject } from "../actions";
import { projectHref } from "../logic";
import { getProjectsOverview, type ProjectSummary } from "../queries";
import { ProjectFields } from "./fields";
import { LogHoursSheet } from "./rows";

/** La lista de proyectos de una sección: la comparten Proyectos (personal) y Empresa. */
export async function ProjectsView({ scope }: { scope: Scope }) {
  "use cache: private";
  screenCache();
  const { userId, clients, active, delivered, stats } = await getProjectsOverview(scope);
  const today = todayISO();
  const business = scope === "empresa";

  return (
    <>
      <StatRow>
        <Stat value={stats.active} label="En curso" accent />
        {business ? (
          <Stat value={stats.perHour === null ? "—" : formatPerHour(stats.perHour).replace("/h", "")} label="€/hora media" />
        ) : (
          <Stat value={delivered.length} label="Terminados" />
        )}
        <Stat value={formatHours(stats.monthHours)} label="Horas este mes" />
      </StatRow>

      <Section
        title="En marcha"
        aside={
          active.length > 0 && <LogHoursSheet projects={active} today={today} trigger={{ label: "Apuntar horas" }} />
        }
      >
        {active.length ? (
          <ProjectList projects={active} />
        ) : (
          <EmptyState icon={business ? "company" : "work"} title="Sin proyectos en marcha">
            {business
              ? "Añade los trabajos para clientes y los productos de la empresa: features, horas, facturas y €/hora real."
              : "Añade tus proyectos personales: features, horas y enlaces."}
          </EmptyState>
        )}
      </Section>

      {delivered.length > 0 && (
        <Section title="Terminados" aside={<span className="text-[13px] text-muted">Portfolio</span>}>
          <ProjectList projects={delivered} />
        </Section>
      )}

      <FormSheet
        title="Nuevo proyecto"
        trigger={{ label: "Añadir proyecto", icon: "plus", variant: "drop" }}
        action={saveProject.bind(null, null)}
        upload={{ userId, folder: "covers", accept: "image/*", label: "Foto de portada (opcional)" }}
        submitLabel="Crear"
      >
        <ProjectFields clients={clients} scope={scope} />
      </FormSheet>
    </>
  );
}

function ProjectList({ projects }: { projects: Array<ProjectSummary & { coverUrl: string | null }> }) {
  return (
    <div className="list-grid">
      {projects.map((p) => {
        const status = PROJECT_STATUS[p.status];
        const figure = p.perHour === null ? formatHours(p.hours) : formatPerHour(p.perHour);
        return (
          <Link key={p.id} href={projectHref(p)} prefetch className="flex items-center gap-3.5 py-3.5">
            <CoverArt item={p} url={p.coverUrl} />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[15px] leading-snug font-semibold">{p.name}</span>
              <span className="font-mono text-xs text-muted">{p.scope === "empresa" ? `${p.clientName} · ${figure}` : figure}</span>
              <span className="mt-1 flex items-center gap-2.5">
                <ProgressBar value={p.total ? (p.done / p.total) * 100 : 0} className="flex-1" />
                <span className="font-mono text-xs text-muted">
                  {p.done}/{p.total}
                </span>
                <Chip tone={status.tone}>{status.label}</Chip>
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
