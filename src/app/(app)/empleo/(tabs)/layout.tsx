import { PageHeader } from "@/components/layout/page-header";
import { TopNav, type NavItem } from "@/components/layout/tab-nav";

const TABS: NavItem[] = [
  { href: "/empleo/curriculum", label: "Currículum" },
  { href: "/empleo/ofertas", label: "Ofertas" },
  { href: "/empleo/empresas", label: "Empresas" },
];

/** Empleo (specs 013, 016 y 018): pestañas Currículum, Ofertas y Empresas arriba del todo y, debajo, el título con la vuelta a Hoy. */
export default function EmpleoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopNav items={TABS} label="Secciones de empleo" />
      <PageHeader title="Empleo" back={{ href: "/areas", label: "Áreas" }} />
      {children}
    </>
  );
}
