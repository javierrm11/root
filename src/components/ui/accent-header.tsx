import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Cabecera de acento a todo el ancho de las fichas (asignatura, tipo de ejercicio): volver, título,
 * una cifra grande y los botones. Va la primera de la página: sube hasta arriba del marco, y la
 * sombra pinta el color hasta los lados (clip-path la recorta arriba y abajo). Lo que vaya debajo
 * (las pestañas) monta sobre ella con `-mt-3.5` y mide como mucho 828 px, salvo con `fullWidth`.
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
    <header className="-mt-[calc(env(safe-area-inset-top)+20px)] bg-accent pt-[calc(env(safe-area-inset-top)+24px)] pb-7 text-ink shadow-[0_0_0_100vmax_var(--accent)] [clip-path:inset(0_-100vmax)] md:-mt-[calc(env(safe-area-inset-top)+32px)]">
      <div className={cn("mx-auto flex flex-col gap-4", !fullWidth && "max-w-[828px]")}>
        <Link href={back.href} className="inline-flex min-h-8 items-center self-start text-sm font-bold">
          ‹ {back.label}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className={cn("min-w-0", wide && "flex-[1_1_320px]")}>
            {eyebrow && <p className="mb-1 text-[13px] font-bold">{eyebrow}</p>}
            <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em]">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm leading-normal font-semibold">{subtitle}</p>}
          </div>
          {stat && (
            <div className="text-right">
              <span className="block text-[44px] leading-none font-extrabold">{stat.value}</span>
              <span className="text-[13px] font-bold">{stat.label}</span>
            </div>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
