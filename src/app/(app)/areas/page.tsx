import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Icon, type IconName } from "@/components/ui/icon";
import { Group, GroupRows, IconBadge, Row, Skeleton } from "@/components/ui/primitives";
import { screenCache } from "@/lib/cache";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/constants";
import { plural } from "@/lib/format";
import { getToday } from "@/features/hoy/queries";
import { getIdeas, getProjectsOverview } from "@/features/proyectos/queries";

export const metadata = { title: "Áreas" };

export default function AreasPage() {
  return (
    <>
      <PageHeader title="Áreas" />
      <Suspense fallback={<Skeleton lines={6} />}>
        <Areas />
      </Suspense>
    </>
  );
}

/** El acceso a un módulo, con lo más importante que tiene hoy. */
function Tile({ href, icon, tone, name, value, detail }: { href: string; icon: IconName; tone: Tone; name: string; value: ReactNode; detail: string }) {
  return (
    <Link href={href} prefetch className="flex min-h-32 flex-col gap-2 rounded-[20px] bg-surface p-3.5 shadow-[var(--shadow)] active:opacity-70">
      <span className={cn("flex items-center gap-2 text-sm font-bold text-[var(--c)]", `tone-${tone}`)}>
        <Icon name={icon} size={18} />
        {name}
      </span>
      <span className="line-clamp-2 text-2xl leading-tight font-extrabold tracking-[-0.02em]">{value}</span>
      <span className="text-[13px] leading-snug font-semibold text-muted">{detail}</span>
    </Link>
  );
}

async function Areas() {
  "use cache: private";
  screenCache();
  const [{ nextExam, gym, content, streak, goals, inboxCount, unread }, { active }, ideas] = await Promise.all([
    getToday(),
    getProjectsOverview("personal"),
    getIdeas("personal"),
  ]);
  const rows: Array<{ href: string; icon: IconName; tone: Tone; title: string; subtitle: string }> = [
    { href: "/empleo", icon: "cv", tone: "work", title: "Empleo", subtitle: "Tu CV, ofertas y empresas" },
    { href: "/habitos", icon: "flame", tone: "acc", title: "Hábitos", subtitle: streak ? `Racha de ${plural(streak, "día")}` : "Tus rutinas diarias" },
    { href: "/objetivos", icon: "target", tone: "study", title: "Objetivos", subtitle: goals.length ? "Del trimestre, en marcha" : "Del trimestre" },
    { href: "/bandeja", icon: "inbox", tone: "gym", title: "Bandeja", subtitle: inboxCount ? `${inboxCount} sin clasificar` : "Nada pendiente" },
    { href: "/avisos", icon: "bell", tone: "content", title: "Avisos", subtitle: unread ? `${unread} sin leer` : "Todo leído" },
    { href: "/revision", icon: "repeat", tone: "study", title: "Revisión semanal", subtitle: "La semana en números" },
    { href: "/ajustes", icon: "settings", tone: "mut", title: "Ajustes", subtitle: "Paleta, Claude y avisos" },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Tile
          href="/estudios"
          icon="book"
          tone="study"
          name="Estudios"
          value={nextExam ? plural(nextExam.days, "día") : "Al día"}
          detail={nextExam ? `para ${nextExam.subjectName}` : "Sin exámenes a la vista"}
        />
        <Tile
          href="/gym"
          icon="gym"
          tone="gym"
          name="Gym"
          value={gym.active ? "En curso" : gym.routines.map((r) => r.name).join(" y ") || "Descanso"}
          detail={gym.active ? "Sigue donde lo dejaste" : gym.routines.length ? "Toca hoy" : "Hoy no toca rutina"}
        />
        <Tile
          href="/proyectos"
          icon="work"
          tone="work"
          name="Proyectos"
          value={active.length ? plural(active.length, "proyecto") : "Ninguno"}
          detail={plural(ideas.length, "idea")}
        />
        <Tile
          href="/contenido"
          icon="video"
          tone="content"
          name="Contenido"
          value={content.today.length ? `${content.today.length} hoy` : "Libre"}
          detail={content.today.length ? content.today.map(({ task }) => task.label.toLowerCase()).join(", ") : "Nada planificado hoy"}
        />
      </div>

      <Group>
        <GroupRows>
          {rows.map((row) => (
            <Row key={row.href} large href={row.href} leading={<IconBadge icon={row.icon} tone={row.tone} />} title={row.title} subtitle={row.subtitle} />
          ))}
        </GroupRows>
      </Group>
    </>
  );
}
