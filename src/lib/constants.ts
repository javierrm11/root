// Catálogos de la app. Las claves coinciden con los enums de Postgres (supabase/migrations).

/** Colores de categoría. "acc" = acento de la paleta, "mut" = gris. */
export type Tone = "study" | "work" | "content" | "gym" | "acc" | "mut";

type Entry = { label: string; tone?: Tone; short?: string };
type Catalog<K extends string> = Record<K, Entry>;

const catalog = <K extends string>(entries: Catalog<K>) => entries;

export const SUBJECT_TONES = catalog({
  study: { label: "Azul", tone: "study" },
  work: { label: "Ámbar", tone: "work" },
  content: { label: "Rosa", tone: "content" },
  gym: { label: "Verde", tone: "gym" },
  acc: { label: "Acento", tone: "acc" },
});

export const COVER_PATTERNS = catalog({
  dots: { label: "Puntos" },
  diam: { label: "Rombos" },
  rings: { label: "Anillos" },
  grid: { label: "Cuadrícula" },
  stripes: { label: "Rayas" },
});

export const FILE_KINDS = catalog({
  teoria: { label: "Teoría", short: "PDF", tone: "content" },
  boletin: { label: "Boletín", short: "EJ", tone: "study" },
  general: { label: "General", short: "DOC", tone: "mut" },
  otro: { label: "Otro", short: "DOC", tone: "mut" },
});

export const FILE_STATUS = catalog({
  pendiente: { label: "Pendiente", tone: "mut" },
  en_curso: { label: "En curso", tone: "work" },
  hecho: { label: "Hecho", tone: "gym" },
});

export const EXAM_KINDS = catalog({
  parcial: { label: "Parcial" },
  final: { label: "Final" },
  practica: { label: "Práctica" },
  otro: { label: "Otro" },
});

export const EDUCATION_KINDS = catalog({
  titulacion: { label: "Titulación" },
  curso: { label: "Curso o certificado" },
});

export const EDUCATION_LEVELS = catalog({
  eso: { label: "ESO" },
  bachillerato: { label: "Bachillerato" },
  grado_medio: { label: "Grado Medio" },
  grado_superior: { label: "Grado Superior" },
  grado: { label: "Grado universitario" },
  master: { label: "Máster" },
  curso: { label: "Curso" },
  idiomas: { label: "Idiomas" },
  otro: { label: "Otro" },
});

export const AGENDA_CATEGORIES = catalog({
  estudio: { label: "Estudio", tone: "study" },
  contenido: { label: "Contenido", tone: "content" },
  gym: { label: "Gym", tone: "gym" },
  freelance: { label: "Freelance", tone: "work" },
  personal: { label: "Personal", tone: "mut" },
});

export const INBOX_KINDS = catalog({
  tarea: { label: "Tarea", tone: "acc" },
  idea: { label: "Idea", tone: "work" },
  nota: { label: "Nota", tone: "study" },
  contenido: { label: "Contenido", tone: "content" },
});

// ─── Fase 2 · Proyectos y freelance ─────────────────────────────────
export const PROJECT_STATUS = catalog({
  propuesta: { label: "Propuesta", tone: "study" },
  en_curso: { label: "En curso", tone: "acc" },
  pausado: { label: "Pausado", tone: "mut" },
  entregado: { label: "Entregado", tone: "gym" },
});

/** Ámbito de un proyecto o una idea. Coincide con el enum `project_scope`. */
export const SCOPES = catalog({
  personal: { label: "Personal", tone: "study" },
  empresa: { label: "Empresa", tone: "work" },
});

export type Scope = keyof typeof SCOPES;

/** Para qué es un contacto de Empresa (spec 022). Es un `check` de Postgres, no un enum. */
export const CONTACT_KINDS = catalog({
  venta: { label: "Venta", tone: "work" },
  trabajo: { label: "Trabajo", tone: "study" },
});

export type ContactKind = keyof typeof CONTACT_KINDS;

export const FEATURE_COLUMNS = catalog({
  idea: { label: "Idea" },
  todo: { label: "Por hacer" },
  doing: { label: "En curso" },
  done: { label: "Hecho" },
});

export const LEVELS = catalog({
  alto: { label: "Alto", tone: "acc" },
  medio: { label: "Medio", tone: "work" },
  bajo: { label: "Bajo", tone: "mut" },
});

export const INVOICE_STATUS = catalog({
  emitida: { label: "Por cobrar", tone: "work" },
  cobrada: { label: "Cobrada", tone: "gym" },
  vencida: { label: "Vencida", tone: "content" },
});

export const EXPENSE_CATEGORIES = catalog({
  software: { label: "Software" },
  equipo: { label: "Equipo" },
  web: { label: "Web y dominios" },
  diseno: { label: "Diseño" },
  formacion: { label: "Formación" },
  otro: { label: "Otro" },
});

/** Criterios para puntuar ideas (columnas de la tabla ideas) y su peso. */
export const IDEA_CRITERIA = [
  { key: "pain", label: "Dolor del problema", weight: 3 },
  { key: "market", label: "Tamaño de mercado", weight: 3 },
  { key: "monetization", label: "Monetización", weight: 3 },
  { key: "competition", label: "Poca competencia", weight: 2 },
  { key: "speed", label: "MVP rápido", weight: 2 },
  { key: "fit", label: "Encaje contigo", weight: 2 },
  { key: "advantage", label: "Ventaja propia", weight: 2 },
] as const;

// ─── Fase 3 · Contenido (TikTok) ────────────────────────────────────
export const VIDEO_STAGES = catalog({
  guion: { label: "Guion", tone: "study" },
  grabar: { label: "Grabar", tone: "content" },
  editar: { label: "Editar", tone: "work" },
  programado: { label: "Programado", tone: "acc" },
  publicado: { label: "Publicado", tone: "gym" },
});

export const VIDEO_FORMATS = catalog({
  tutorial: { label: "Tutorial" },
  explicacion: { label: "Explicación" },
  reto: { label: "Reto" },
  comparativa: { label: "Comparativa" },
  storytime: { label: "Storytime" },
  setup: { label: "Setup" },
  lista: { label: "Lista" },
  opinion: { label: "Opinión" },
  vlog: { label: "Vlog" },
  tendencia: { label: "Tendencia" },
});

/** Qué se graba en cada parte del guion de un vídeo (va en `videos.scenes`, no es un enum de Postgres). */
export const VIDEO_SHOTS = catalog({
  camara: { label: "A cámara", tone: "content" },
  pantalla: { label: "Pantalla", tone: "study" },
  recurso: { label: "Recurso", tone: "work" },
});

/** Las tres tareas con fecha de cada vídeo y su columna en la tabla videos. */
export const VIDEO_TASKS = [
  { key: "record_date", label: "Grabar", tone: "content" },
  { key: "edit_date", label: "Editar", tone: "work" },
  { key: "publish_date", label: "Publicar", tone: "acc" },
] as const;

/** Qué vende cada publicación de Instagram (spec 026; texto validado por la app, no es un enum de Postgres). */
export const INSTAGRAM_SERVICES = catalog({
  citas: { label: "Citas por WhatsApp", tone: "gym" },
  automatizar: { label: "Automatizar con IA", tone: "acc" },
  webs: { label: "Webs y tiendas", tone: "study" },
  medida: { label: "Programas a medida", tone: "work" },
  general: { label: "Varios servicios", tone: "mut" },
});

/** Lunes = 0 (como publish_windows.weekday). */
export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

// ─── Fase 4 · Gym y objetivos ───────────────────────────────────────
export const PHOTO_ANGLES = catalog({
  frente: { label: "Frente" },
  perfil: { label: "Perfil" },
  espalda: { label: "Espalda" },
});

/** Tipo de serie. El calentamiento no cuenta para récords, progreso ni objetivos. */
export const SET_KINDS = catalog({
  normal: { label: "Normal" },
  calentamiento: { label: "Calentamiento", tone: "work" },
});

/** De dónde sale el progreso de cada objetivo (se calcula solo, salvo "manual"). */
export const GOAL_METRICS = catalog({
  manual: { label: "Lo actualizo a mano", tone: "mut" },
  subject_mastery: { label: "Dominio de una asignatura (%)", tone: "study" },
  exercise_record: { label: "Récord de un ejercicio (kg)", tone: "gym" },
  videos_published: { label: "Vídeos publicados", tone: "content" },
  new_clients: { label: "Clientes nuevos", tone: "work" },
  freelance_hours: { label: "Horas freelance", tone: "work" },
});

// ─── Fase 6 · Práctica por tipos de ejercicio ───────────────────────
export const EXERCISE_STATUS = catalog({
  pendiente: { label: "Pendiente", tone: "mut" },
  practicando: { label: "Practicando", tone: "work" },
  dominado: { label: "Dominado", tone: "gym" },
});

export const PRACTICE_MODES = catalog({
  test: { label: "Test", short: "Eliges una opción" },
  desarrollo: { label: "Desarrollo", short: "Lo resuelves en papel" },
  examen: { label: "Examen", short: "Sin solución, como el de verdad; Claude lo corrige con tus fotos" },
});

/** De quién es el método de una guía (spec 012). Es un `check` de Postgres, no un enum. */
export const GUIDE_METHODS = catalog({
  profesora: { label: "Método de la profesora", tone: "study" },
  claude: { label: "Método Claude", tone: "acc" },
});

export type GuideMethod = keyof typeof GUIDE_METHODS;
export type ExerciseStatus = keyof typeof EXERCISE_STATUS;
export type PracticeMode = keyof typeof PRACTICE_MODES;

// ─── Fase 5 · Ajustes ───────────────────────────────────────────────
export const NOTIFICATIONS = catalog({
  estudio: { label: "Bloques de estudio", short: "Los de la agenda de hoy, por la mañana" },
  plan: { label: "Plan de exámenes", short: "Las tareas de hoy, por la mañana" },
  examenes: { label: "Cuenta atrás de exámenes", short: "A 30, 14, 7, 3 y 1 día" },
  contenido: { label: "Grabar o publicar hoy", short: "Tareas de contenido del día, ideas y guion de TikTok" },
  facturas: { label: "Facturas vencidas", short: "Las que pasan de su fecha" },
  gym: { label: "Entreno del día", short: "La rutina que toca" },
  racha: { label: "Racha en peligro", short: "Por la tarde, si aún no has hecho nada" },
  manana: { label: "Lo de mañana", short: "Resumen por la tarde" },
  domingo: { label: "Revisión del domingo", short: "Recordatorio para hacerla" },
  claude: { label: "Avisos de Claude", short: "Tandas, planes y recordatorios que te deja" },
  silencio: { label: "No molestar de noche", short: "Lo que llegue de 23:00 a 8:00 espera a la mañana" },
});

// ─── Fase 7 · Plan de exámenes y calendario global ─────────────────
export const STUDY_TASK_KINDS = catalog({
  estudiar: { label: "Estudiar", tone: "study" },
  ejercicios: { label: "Ejercicios", tone: "acc" },
  repasar: { label: "Repasar", tone: "gym" },
  simulacro: { label: "Simulacro", tone: "work" },
  otro: { label: "Otro", tone: "mut" },
});

/** Áreas del calendario global (y sus filtros ?area=). */
export const CALENDAR_AREAS = catalog({
  estudios: { label: "Estudios", tone: "study" },
  proyectos: { label: "Proyectos", tone: "work" },
  contenido: { label: "Contenido", tone: "content" },
  gym: { label: "Gym", tone: "gym" },
  personal: { label: "Personal", tone: "mut" },
});

export type StudyTaskKind = keyof typeof STUDY_TASK_KINDS;
export type CalendarArea = keyof typeof CALENDAR_AREAS;

// ─── Currículum (spec 013) ──────────────────────────────────────────
/** Tipo de cada recomendación de Claude sobre el CV. Es un `check` de Postgres, no un enum. */
export const RESUME_ADVICE_KINDS = catalog({
  mejora: { label: "Mejorar el CV", tone: "acc" },
  oferta: { label: "Adaptar a una oferta", tone: "work" },
  aprender: { label: "Qué aprender o hacer", tone: "study" },
});

export type ResumeAdviceKind = keyof typeof RESUME_ADVICE_KINDS;

// ─── Empleo: ofertas (spec 016) ─────────────────────────────────────
/** De dónde sale una oferta. Coincide con el enum `job_source`. «Teléfono» son las que se trabajan llamando. */
export const JOB_SOURCES = catalog({
  linkedin: { label: "LinkedIn", tone: "study" },
  infojobs: { label: "InfoJobs", tone: "work" },
  indeed: { label: "Indeed", tone: "gym" },
  otro: { label: "Otro portal", tone: "mut" },
  correo: { label: "Correo", tone: "acc" },
  telefono: { label: "Teléfono", tone: "content" },
});

/** Cómo va la oferta; lo cambia el usuario. Coincide con el enum `job_status`. */
export const JOB_STATUS = catalog({
  nueva: { label: "Nueva", tone: "acc" },
  aplicada: { label: "Aplicada", tone: "gym" },
  descartada: { label: "Descartada", tone: "mut" },
});

/** Cómo va la empresa cercana; lo cambia el usuario. Coincide con el enum `company_status` (spec 018). */
export const COMPANY_STATUS = catalog({
  pendiente: { label: "Pendiente", tone: "acc" },
  enviada: { label: "Enviada", tone: "gym" },
  descartada: { label: "Descartada", tone: "mut" },
});

/** Qué hacer con la oferta según Claude. Coincide con el enum `job_verdict`. */
export const JOB_VERDICTS = catalog({
  aplicar: { label: "Aplica", tone: "gym" },
  adaptar: { label: "Aplica adaptando el CV", tone: "work" },
  descartar: { label: "No merece la pena", tone: "mut" },
});

/** Cuánto pesa lo que le falta al CV frente a la oferta. Va dentro de `match_gaps` (jsonb), no es un enum. */
export const GAP_SEVERITY = catalog({
  bloquea: { label: "Bloquea", tone: "content" },
  pesa: { label: "Pesa", tone: "work" },
  menor: { label: "Menor", tone: "mut" },
});

export type JobSource = keyof typeof JOB_SOURCES;
export type JobStatus = keyof typeof JOB_STATUS;
export type CompanyStatus = keyof typeof COMPANY_STATUS;
export type JobVerdict = keyof typeof JOB_VERDICTS;
export type GapSeverity = keyof typeof GAP_SEVERITY;

export type PhotoAngle = keyof typeof PHOTO_ANGLES;
export type SetKind = keyof typeof SET_KINDS;
export type GoalMetric = keyof typeof GOAL_METRICS;
export type NotificationKind = keyof typeof NOTIFICATIONS;

export type InstagramService = keyof typeof INSTAGRAM_SERVICES;
export type VideoStage = keyof typeof VIDEO_STAGES;
export type VideoFormat = keyof typeof VIDEO_FORMATS;
export type VideoShot = keyof typeof VIDEO_SHOTS;
export type VideoTask = (typeof VIDEO_TASKS)[number]["key"];

export type IdeaCriterion = (typeof IDEA_CRITERIA)[number]["key"];
export type ProjectStatus = keyof typeof PROJECT_STATUS;
export type FeatureColumn = keyof typeof FEATURE_COLUMNS;
export type Level = keyof typeof LEVELS;
export type InvoiceStatus = keyof typeof INVOICE_STATUS;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export type SubjectTone = keyof typeof SUBJECT_TONES;
export type CoverPattern = keyof typeof COVER_PATTERNS;
export type FileKind = keyof typeof FILE_KINDS;
export type FileStatus = keyof typeof FILE_STATUS;
export type ExamKind = keyof typeof EXAM_KINDS;
export type EducationKind = keyof typeof EDUCATION_KINDS;
export type EducationLevel = keyof typeof EDUCATION_LEVELS;
export type AgendaCategory = keyof typeof AGENDA_CATEGORIES;
export type InboxKind = keyof typeof INBOX_KINDS;

export type Option = { value: string; label: string; tone?: Tone };

/** Convierte un catálogo en opciones para <select> o pills. */
export function toOptions<K extends string>(entries: Catalog<K>, only?: readonly K[]): Option[] {
  return (Object.keys(entries) as K[])
    .filter((key) => !only || only.includes(key))
    .map((key) => ({ value: key, label: entries[key].label, tone: entries[key].tone }));
}

export const keysOf = <K extends string>(entries: Catalog<K>) => Object.keys(entries) as K[];
