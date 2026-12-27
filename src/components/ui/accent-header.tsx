import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icon";

/**
 * Cabecera de las fichas (asignatura, tipo de ejercicio): volver, título, una cifra destacada y los
 * botones, sobre el fondo de la página. Lo que vaya debajo (las pestañas) puede montar sobre ella con
 * `-mt-3.5` y mide como mucho 828 px, salvo con `fullWidth`.
 */
export function AccentHeader({
  back,
  eyebrow,
  title,
  subtitle,
  stat,
  wide,
  fullWidth,
  children,
}: {
  back: { href: string; label: string };
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  stat?: { value: ReactNode; label: string } | null;
  /** Para títulos y descripciones largos: en el móvil la cifra baja a otra línea. */
  wide?: boolean;
  /** Ocupa todo el ancho del contenido, sin el tope de 828 px. */
  fullWidth?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className={cn("flex flex-col gap-3 pb-7", !fullWidth && "mx-auto w-full max-w-[828px]")}>
      <Link href={back.href} className="-ml-1 inline-flex min-h-11 items-center gap-0.5 self-start text-[15px] font-bold text-acc">
        <Icon name="chevron-left" size={22} />
        {back.label}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className={cn("min-w-0 flex-1", wide && "flex-[1_1_320px]")}>
          {eyebrow && <p className="mb-1 text-[13px] font-semibold text-muted">{eyebrow}</p>}
          <h1 className="text-[30px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm leading-normal font-semibold text-muted">{subtitle}</p>}
        </div>
        {stat && (
          <div className="rounded-[20px] bg-surface px-4 py-3 text-right shadow-[var(--shadow)]">
            <span className="block text-[34px] leading-none font-extrabold text-acc">{stat.value}</span>
            <span className="text-[13px] font-semibold text-muted">{stat.label}</span>
          </div>
        )}
      </div>
      {children}
    </header>
  );
}
