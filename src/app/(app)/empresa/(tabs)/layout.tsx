import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TopNav, type NavItem } from "@/components/layout/tab-nav";
import { PendingChip } from "@/features/proyectos/components/pending-chip";

const TABS: NavItem[] = [
  { href: "/empresa", label: "Proyectos", exact: true },
  { href: "/empresa/ideas", label: "Ideas" },
  { href: "/empresa/contactos", label: "Contactos" },
  { href: "/empresa/clientes", label: "Clientes" },
  { href: "/empresa/finanzas", label: "Finanzas" },
];

/** Empresa (specs 021 y 022): proyectos, ideas, contactos, clientes y finanzas, con lo pendiente de cobro en la cabecera. */
export default function EmpresaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopNav items={TABS} label="Secciones de la empresa" />
      <PageHeader
        title="Empresa"
        actions={
          <Suspense fallback={null}>
            <PendingChip />
          </Suspense>
        }
      />
      {children}
    </>
  );
}
