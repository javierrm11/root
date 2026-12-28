import type { Tone } from "@/lib/constants";
import type { IconName } from "@/components/ui/icon";

export type NavItem = { href: string; label: string; icon?: IconName; exact?: boolean };
export type MenuItem = NavItem & { icon: IconName; short: string; hint: string; tone: Tone };

const HOY: NavItem = { href: "/", label: "Hoy", icon: "home", exact: true };
const SEMANA: NavItem = { href: "/calendario", label: "Semana", icon: "calendar" };

const EMPRESA: NavItem = { href: "/empresa", label: "Empresa", icon: "company" };

/** Barra inferior del móvil: Hoy · Semana · (captura) · Empresa · Áreas. */
export const BAR: NavItem[] = [HOY, SEMANA, EMPRESA, { href: "/areas", label: "Áreas", icon: "grid" }];

/** Menú lateral (tablet y ordenador): Hoy, Semana, Empresa y los módulos, sin pasar por Áreas. */
export const MODULES: NavItem[] = [
  HOY,
  SEMANA,
  EMPRESA,
  { href: "/estudios", label: "Estudios", icon: "book" },
  { href: "/proyectos", label: "Proyectos", icon: "work" },
  { href: "/contenido", label: "Contenido", icon: "video" },
  { href: "/gym", label: "Gym", icon: "gym" },
];

/** Módulos de apoyo: menú del avatar en el móvil y parte baja del menú lateral. */
export const MENU: MenuItem[] = [
  { href: "/calendario", label: "Calendario", short: "Calendario", hint: "Todo lo que pasa cada día, en un sitio", icon: "calendar", tone: "acc" },
  { href: "/avisos", label: "Avisos", short: "Avisos", hint: "Notificaciones y recordatorios de Claude", icon: "bell", tone: "content" },
  { href: "/habitos", label: "Hábitos", short: "Hábitos", hint: "Tus rutinas diarias y rachas", icon: "flame", tone: "gym" },
  { href: "/objetivos", label: "Objetivos del trimestre", short: "Objetivos", hint: "Conectados a tus módulos", icon: "target", tone: "acc" },
  { href: "/revision", label: "Revisión semanal", short: "Revisión", hint: "La semana en números", icon: "repeat", tone: "study" },
  { href: "/bandeja", label: "Bandeja de entrada", short: "Bandeja", hint: "Lo que apuntas con el botón +", icon: "inbox", tone: "work" },
  { href: "/empleo", label: "Empleo", short: "Empleo", hint: "Tu CV, ofertas y empresas", icon: "cv", tone: "work" },
  { href: "/ajustes", label: "Ajustes", short: "Ajustes", hint: "Paleta, IA, Claude y notificaciones", icon: "settings", tone: "mut" },
];
