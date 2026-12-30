// Filas de la base de datos (espejo de supabase/migrations).
import type {
  AgendaCategory,
  CoverPattern,
  EducationKind,
  EducationLevel,
  ExamKind,
  ExpenseCategory,
  FeatureColumn,
  FileKind,
  FileStatus,
  IdeaCriterion,
  InboxKind,
  InvoiceStatus,
  Level,
  ProjectStatus,
  Scope,
  ContactKind,
  SubjectTone,
  InstagramService,
  VideoFormat,
  VideoShot,
  VideoStage,
  PhotoAngle,
  GoalMetric,
  NotificationKind,
  ExerciseStatus,
  GuideMethod,
  PracticeMode,
  StudyTaskKind,
  SetKind,
  ResumeAdviceKind,
  JobSource,
  JobStatus,
  JobVerdict,
  GapSeverity,
  CompanyStatus,
} from "./constants";

type Owned = { id: string; user_id: string; created_at: string };

/** Portada generada o subida: la comparten asignaturas y proyectos. */
export type Cover = {
  tone: SubjectTone;
  pattern: CoverPattern;
  glyph: string | null;
  cover_path: string | null;
};

export type Subject = Owned &
  Cover & {
    name: string;
    code: string | null;
    description: string | null;
    course_year: number;
    semester: number;
    position: number;
  };

export type Topic = Owned & {
  subject_id: string;
  title: string;
  /** Dominio fijado a mano; solo cuenta si mastery_manual. El efectivo se calcula al leer (spec 010). */
  mastery: number;
  mastery_manual: boolean;
  position: number;
  summary: string | null;
  summary_at: string | null;
};

export type TopicContent = Owned & {
  topic_id: string;
  title: string;
  done: boolean;
  position: number;
};

export type TopicFormula = Owned & {
  topic_id: string;
  title: string;
  formula: string;
  explanation: string | null;
  position: number;
};

/** Lo común a una publicación de LinkedIn o de Instagram (specs 015, 023 y 026). `body`: el texto entero, listo para pegar. */
export type SocialPost = Owned & {
  title: string;
  body: string;
  publish_date: string;
  publish_time: string;
  reason: string | null;
  published_at: string | null;
  /** Cuándo la publica root; null si el usuario no la ha programado. */
  scheduled_at: string | null;
  /** Reserva: se está publicando desde entonces. */
  claimed_at: string | null;
  publish_error: string | null;
};

export type LinkedinPost = SocialPost & {
  image_path: string | null;
  image_alt: string | null;
  linkedin_urn: string | null;
};

/** Una imagen o un carrusel de hasta 10, para vender (spec 026). */
export type InstagramPost = SocialPost & {
  service: InstagramService;
  image_paths: string[];
  image_alts: string[];
  permalink: string | null;
};

/** Conexión de Instagram de un usuario (spec 026). `token` va cifrado. */
export type InstagramAccount = Owned & { name: string; ig_user_id: string; token: string; expires_at: string };

/** Conexión de LinkedIn de un usuario (spec 023). `token` va cifrado. */
export type LinkedinAccount = Owned & {
  name: string;
  member_urn: string;
  token: string;
  expires_at: string;
};

export type StudyFile = Owned & {
  subject_id: string;
  topic_id: string | null;
  kind: FileKind;
  name: string;
  storage_path: string;
  size_bytes: number | null;
  mime_type: string | null;
  status: FileStatus | null;
  /** Texto del archivo para Claude (Markdown con marcas "--- Página N ---"). */
  content_md: string | null;
  content_source: "pdf" | "gemini" | null;
  content_at: string | null;
};

export type Exam = Owned & {
  subject_id: string;
  kind: ExamKind;
  title: string | null;
  exam_date: string;
  start_time: string | null;
  grade: number | null;
  notes: string | null;
  /** Temas que entran; vacío = todos los de la asignatura (se resuelven con examTopics). */
  topic_ids: string[];
};

/** Tabla sin uso desde la spec 008 (se dejó en la base de datos); ya no la lee ni la escribe la app. */
export type Flashcard = Owned & {
  subject_id: string;
  topic_id: string | null;
  front: string;
  back: string;
  fsrs: Record<string, unknown> | null;
  due: string;
};

export type Education = Owned & {
  kind: EducationKind;
  level: EducationLevel;
  title: string;
  center: string | null;
  start_year: number | null;
  end_year: number | null;
  hours: number | null;
  grade: string | null;
  certificate_path: string | null;
  notes: string | null;
};

export type AgendaItem = Owned & {
  day: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  notes: string | null;
  category: AgendaCategory;
  done: boolean;
};

export type Habit = Owned & { name: string; position: number; archived: boolean };

export type InboxItem = Owned & { kind: InboxKind; content: string; processed_at: string | null };

// ─── Fase 2 ─────────────────────────────────────────────────────────
export type Client = Owned & {
  name: string;
  contact_name: string | null;
  contact: string | null;
  notes: string | null;
  last_contact: string | null;
};

export type Project = Owned &
  Cover & {
    client_id: string | null;
    name: string;
    description: string | null;
    status: ProjectStatus;
    scope: Scope;
    budget: number | null;
    start_date: string | null;
    end_date: string | null;
    tech: string[];
    website: string | null;
    repo_url: string | null;
  };

export type ProjectFeature = Owned & {
  project_id: string;
  title: string;
  col: FeatureColumn;
  impact: Level;
  effort: Level;
  position: number;
};

export type TimeEntry = Owned & { project_id: string; day: string; hours: number; note: string | null };

export type Idea = Owned &
  Record<IdeaCriterion, number> & {
    title: string;
    description: string | null;
    project_id: string | null;
    scope: Scope;
    /** Última valoración de Claude (a null si no hay). */
    claude_review: string | null;
    claude_scores: Record<IdeaCriterion, number> | null;
    claude_review_at: string | null;
    claude_review_basis: string | null;
  };

export type Contact = Owned & {
  name: string;
  kind: ContactKind;
  stage: string;
  phone: string | null;
  web: string | null;
  next_call: string | null;
  notes: string | null;
};

export type ContactCall = Owned & {
  contact_id: string;
  day: string;
};

export type Invoice = Owned & {
  client_id: string | null;
  project_id: string | null;
  number: string | null;
  concept: string | null;
  amount: number;
  issue_date: string;
  due_date: string | null;
  paid_date: string | null;
  status: InvoiceStatus;
};

export type Expense = Owned & { day: string; concept: string; category: ExpenseCategory; amount: number };

// ─── Fase 3 ─────────────────────────────────────────────────────────
export type ContentIdea = Owned & {
  title: string;
  hook: string | null;
  format: VideoFormat;
  hashtags: string | null;
  notes: string | null;
  /** Día de vídeo para el que la propuso Claude (spec 025); null = del banco. */
  proposed_for: string | null;
  reason: string | null;
  /** Sustituida por otra tanda de ideas. */
  dismissed: boolean;
};

/** Una parte del guion de un vídeo (`videos.scenes`). */
export type VideoScene = {
  title: string;
  seconds: number;
  shot: VideoShot;
  /** Lo que se dice, literal ("" si no se habla). */
  say: string;
  visual: string;
  text: string | null;
  tip: string | null;
};

export type Video = Owned & {
  idea_id: string | null;
  title: string;
  format: VideoFormat;
  series: string | null;
  stage: VideoStage;
  record_date: string | null;
  edit_date: string | null;
  publish_date: string | null;
  publish_time: string | null;
  duration_s: number | null;
  sound: string | null;
  hashtags: string | null;
  hook: string | null;
  body: string | null;
  cta: string | null;
  notes: string | null;
  /** Guion por partes de Claude (spec 025); si lo hay, manda sobre hook, body y cta. */
  scenes: VideoScene[] | null;
  prep: string[];
  caption: string | null;
  script_at: string | null;
};

export type PublishWindow = Owned & { weekday: number; start_time: string; end_time: string; note: string | null };

// ─── Fase 4 ─────────────────────────────────────────────────────────
export type Exercise = Owned & { name: string; muscle_group: string | null };

export type Routine = Owned & { name: string; weekdays: number[]; notes: string | null };

export type RoutineExercise = Owned & {
  routine_id: string;
  exercise_id: string;
  position: number;
  rest_s: number | null;
};

/** Plan de una serie de un ejercicio de rutina. */
export type RoutineSet = Owned & {
  routine_exercise_id: string;
  set_no: number;
  weight_kg: number | null;
  reps: string;
  kind: SetKind;
};

export type Workout = Owned & {
  routine_id: string | null;
  day: string;
  started_at: string;
  finished_at: string | null;
  notes: string | null;
};

export type WorkoutSet = Owned & {
  workout_id: string;
  exercise_id: string;
  set_no: number;
  weight_kg: number | null;
  reps: number | null;
  done: boolean;
  kind: SetKind;
  /** Repeticiones objetivo del plan («8», «6-8», «fallo»), si venía de una rutina. */
  target_reps: string | null;
};

export type BodyMetric = Owned & {
  day: string;
  weight_kg: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  arm_cm: number | null;
};

export type ProgressPhoto = Owned & { day: string; angle: PhotoAngle; storage_path: string };

export type Goal = Owned & {
  title: string;
  metric: GoalMetric;
  ref_id: string | null;
  target: number;
  manual_value: number;
  start_date: string;
  end_date: string;
};

// ─── Fase 5 ─────────────────────────────────────────────────────────
export type Settings = Owned & {
  notifications: Record<NotificationKind, boolean>;
  /** Secreto de su conector de Claude (URL /api/mcp/<secreto>); el dueño usa MCP_SECRET. */
  mcp_secret: string | null;
};

export type PlanItem = { title: string; day: string; category: AgendaCategory; added?: boolean };

export type WeeklyReview = Owned & {
  week_start: string;
  stats: Record<string, number>;
  summary: string | null;
  good: string[];
  improve: string[];
  plan: PlanItem[];
};

// ─── Fase 6 · Práctica por tipos de ejercicio ───────────────────────
export type ExerciseType = Owned & {
  topic_id: string;
  name: string;
  description: string | null;
  count: number | null;
  examples: string | null;
  guide: string | null;
  guide_at: string | null;
  /** Spec 012: de quién es el método de la guía; las guías antiguas no lo tienen. */
  guide_method: GuideMethod | null;
  /** Spec 012: archivo y página de donde sale el método (o el motivo, con «claude»). */
  guide_source: string | null;
  status: ExerciseStatus;
  position: number;
};

export type PracticeSet = Owned & {
  exercise_type_id: string;
  mode: PracticeMode;
  /** Spec 012: título que pone Claude; las tandas antiguas no lo tienen. */
  title: string | null;
  correct: number | null;
  total: number | null;
  finished_at: string | null;
  /** Spec 019 (examen): nota sobre 10 que pone Claude, su comentario general y cuándo corrigió. */
  score: number | null;
  feedback: string | null;
  corrected_at: string | null;
};

export type PracticeItem = Owned & {
  set_id: string;
  position: number;
  question: string;
  options: string[] | null;
  correct_option: number | null;
  answer: string | null;
  hint: string | null;
  solution: string;
  chosen_option: number | null;
  correct: boolean | null;
  answered_at: string | null;
  /** Spec 019 (examen): comentario de Claude sobre este ejercicio. */
  feedback: string | null;
};

/** Figura PNG de una guía o tanda (spec 004) o del resumen de un tema (spec 011): de un tipo o de un tema, nunca de los dos. */
export type StudyFigure = Owned & {
  exercise_type_id: string | null;
  topic_id: string | null;
  storage_path: string;
  description: string;
  source: "recorte" | "dibujo";
};

// ─── Fase 7 · Plan de exámenes y avisos ─────────────────────────────
export type ClaudeRequest = Owned & {
  /** "summary": peticiones del resumen del tema (spec 011). */
  kind: "types" | "guide" | "practice" | "summary";
  options: Record<string, string>;
  extra: string;
  used_at: string;
};

export type StudySession = Owned & {
  subject_id: string;
  topic_id: string | null;
  day: string;
  seconds: number;
  source: "auto" | "manual";
  started_at: string;
  ended_at: string | null;
};

export type StudyTask = Owned & {
  day: string;
  subject_id: string | null;
  topic_id: string | null;
  exercise_type_id: string | null;
  kind: StudyTaskKind;
  title: string;
  notes: string | null;
  done: boolean;
  done_at: string | null;
  position: number;
};

export type AppNotification = Owned & {
  kind: string;
  title: string;
  body: string | null;
  url: string | null;
  send_at: string;
  sent_at: string | null;
  read_at: string | null;
};

// ─── Currículum (spec 013) ──────────────────────────────────────────
/** El CV en PDF del usuario: una sola fila, que se sustituye al subir otro. */
export type Resume = Owned & {
  file_path: string;
  file_name: string;
  /** Texto del PDF para Claude; la pantalla no lo lee. */
  content_md: string | null;
  uploaded_at: string;
};

/** Recomendación de Claude sobre el CV, en Markdown. */
export type ResumeAdvice = Owned & { kind: ResumeAdviceKind; title: string; body: string };

/** Lo que le falta al CV frente a una oferta, con su gravedad. */
export type JobGap = { texto: string; gravedad: GapSeverity };

/** Oferta de trabajo (spec 016): lo que guarda Claude, su valoración, el CV adaptado y el guion de la llamada. */
export type JobOffer = Owned & {
  title: string;
  company: string;
  source: JobSource;
  status: JobStatus;
  /** Clave para no repetir ofertas (`offerKey`). */
  dedupe_key: string;
  url: string | null;
  location: string | null;
  salary: string | null;
  description: string | null;
  contact: string | null;
  posted_on: string | null;
  match_score: number | null;
  match_verdict: JobVerdict | null;
  match_summary: string | null;
  match_fits: string[];
  match_gaps: JobGap[];
  match_mismatch: string[];
  match_advice: string | null;
  rated_at: string | null;
  /** `resumes.uploaded_at` del CV con el que se valoró (null si no se registró). */
  rated_resume_at: string | null;
  /** PDF del CV adaptado en Storage: {user_id}/ofertas/<uuid>.pdf. */
  cv_path: string | null;
  cv_letter: string | null;
  cv_at: string | null;
  /** Spec 017: el CV adaptado en texto (Markdown). El PDF ya no se guarda en la app. */
  cv_text: string | null;
  /** Spec 017: el correo para enviar el CV (dirección, asunto y texto). */
  email_to: string | null;
  email_subject: string | null;
  email_body: string | null;
  email_at: string | null;
  call_script: string | null;
  call_script_at: string | null;
};

/** Spec 018: una empresa cercana (de Google Places) a la que enviar el CV. */
export type JobCompany = Owned & {
  /** Identificador del lugar en Google (único por usuario). */
  place_id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  /** Distancia en línea recta a Villafranca de Córdoba, con 1 decimal. */
  distance_km: number;
  website: string | null;
  phone: string | null;
  maps_url: string | null;
  /** Lo cambia solo el usuario. */
  status: CompanyStatus;
  sent_at: string | null;
  /** El correo para enviar el CV (lo escribe Claude por MCP). */
  email_to: string | null;
  email_subject: string | null;
  email_body: string | null;
  email_at: string | null;
  /** Cuándo se trajeron los datos de Google (se refrescan a los 30 días). */
  fetched_at: string;
};
