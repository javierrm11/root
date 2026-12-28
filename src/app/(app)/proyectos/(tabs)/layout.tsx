import { PageHeader } from "@/components/layout/page-header";
import { TopNav, type NavItem } from "@/components/layout/tab-nav";

const TABS: NavItem[] = [
  { href: "/proyectos", label: "Proyectos", exact: true },
  { href: "/proyectos/ideas", label: "Ideas" },
];

/** Proyectos personales: pestañas arriba del todo y, debajo, el título. */
export default function ProyectosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopNav items={TABS} label="Secciones de proyectos" />
      <PageHeader title="Proyectos" />
      {children}
    </>
  );
}
