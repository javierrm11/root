// Fila mínima válida de cada tabla de `public`, con sus padres. La usan los tests de RLS (CA-36):
// si creas una tabla nueva, añade aquí su fila o el test fallará con su nombre.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type Fields = Record<string, unknown>;
type RowFactory = (db: SupabaseClient) => Promise<Fields>;

const DAY = "2026-11-29";
const uid = () => randomUUID().slice(0, 8);
const parent = (table: string) => async (db: SupabaseClient) => (await insertMinimal(db, table)).id;

const subject = parent("subjects");
const topic = parent("topics");

export const MINIMAL_ROWS: Record<string, RowFactory> = {
  // fase 1
  subjects: async () => ({ name: "Asignatura" }),
  topics: async (db) => ({ subject_id: await subject(db), title: "Tema" }),
  topic_contents: async (db) => ({ topic_id: await topic(db), title: "Contenido" }),
  study_files: async (db) => ({ subject_id: await subject(db), name: "a.pdf", storage_path: `x/${uid()}.pdf` }),
  exams: async (db) => ({ subject_id: await subject(db), exam_date: DAY }),
  flashcards: async (db) => ({ subject_id: await subject(db), front: "P", back: "R" }),
  education: async () => ({ title: "Grado" }),
  agenda_items: async () => ({ day: DAY, title: "Bloque" }),
  habits: async () => ({ name: "Leer" }),
  habit_logs: async (db) => ({ habit_id: await parent("habits")(db), day: DAY }),
  inbox_items: async () => ({ content: "Nota" }),
  // fase 2
  clients: async () => ({ name: "Cliente" }),
  projects: async () => ({ name: "Proyecto" }),
  project_features: async (db) => ({ project_id: await parent("projects")(db), title: "Feature" }),
  time_entries: async (db) => ({ project_id: await parent("projects")(db), day: DAY, hours: 1 }),
  ideas: async () => ({ title: "Idea" }),
  invoices: async () => ({ amount: 100, issue_date: DAY }),
  expenses: async () => ({ day: DAY, concept: "Hosting", amount: 5 }),
  contacts: async () => ({ name: "Negocio" }),
  contact_calls: async (db) => ({ contact_id: await parent("contacts")(db), day: DAY }),
  // fase 3
  content_ideas: async () => ({ title: "Idea de vídeo" }),
  videos: async () => ({ title: "Vídeo" }),
  publish_windows: async () => ({ weekday: 0, start_time: "18:00", end_time: "20:00" }),
  // fase 4
  exercises: async () => ({ name: `Sentadilla ${uid()}` }),
  routines: async () => ({ name: "Pierna" }),
  routine_exercises: async (db) => ({ routine_id: await parent("routines")(db), exercise_id: await parent("exercises")(db) }),
  routine_sets: async (db) => ({ routine_exercise_id: await parent("routine_exercises")(db), set_no: 1 }),
  workouts: async () => ({ day: DAY }),
  workout_sets: async (db) => ({ workout_id: await parent("workouts")(db), exercise_id: await parent("exercises")(db), set_no: 1 }),
  body_metrics: async () => ({ day: DAY }),
  progress_photos: async () => ({ day: DAY, angle: "frente", storage_path: `x/${uid()}.jpg` }),
  goals: async () => ({ title: "Objetivo", target: 10, start_date: DAY, end_date: "2026-12-31" }),
  // fase 5
  settings: async () => ({}),
  push_subscriptions: async () => ({ endpoint: `https://push.test/${uid()}`, p256dh: "p", auth: "a" }),
  weekly_reviews: async () => ({ week_start: "2026-11-23", stats: {} }),
  // fase 6
  exercise_types: async (db) => ({ topic_id: await topic(db), name: "Tipo" }),
  practice_sets: async (db) => ({ exercise_type_id: await parent("exercise_types")(db), mode: "test" }),
  practice_items: async (db) => ({ set_id: await parent("practice_sets")(db), question: "¿?", solution: "Sí" }),
  study_figures: async (db) => ({
    exercise_type_id: await parent("exercise_types")(db),
    storage_path: `x/${uid()}.png`,
    description: "Figura",
    source: "dibujo",
  }),
  study_sessions: async (db) => ({ subject_id: await subject(db), day: DAY, seconds: 60, source: "auto" }),
  claude_requests: async () => ({ kind: "practice" }),
  // fase 7
  study_tasks: async () => ({ day: DAY, title: "Estudiar" }),
  notifications: async () => ({ kind: "claude", title: "Aviso" }),
  // spec 013: currículum (resumes admite una sola fila por usuario)
  resumes: async () => ({ file_path: `x/${uid()}.pdf`, file_name: "cv.pdf" }),
  resume_advice: async () => ({ kind: "mejora", title: "Consejo", body: "Texto" }),
  // spec 014: fórmulas del tema
  topic_formulas: async (db) => ({ topic_id: await topic(db), title: "Fórmula", formula: "x" }),
  // spec 015: publicaciones de LinkedIn
  linkedin_posts: async () => ({ title: "Post", body: "Texto", publish_date: "2026-12-20", publish_time: "09:00" }),
  // spec 023: conexión de LinkedIn (una por usuario)
  linkedin_accounts: async () => ({ name: "Persona", member_urn: "urn:li:person:test", token: "v1.x.y.z", expires_at: "2027-01-01T00:00:00Z" }),
  // spec 026: publicaciones y conexión de Instagram
  instagram_posts: async () => ({ title: "Post", body: "Texto", image_paths: ["x/instagram/a.jpg"], publish_date: "2026-12-20", publish_time: "09:00" }),
  instagram_accounts: async () => ({ name: "cuenta", ig_user_id: "1", token: "v1.x.y.z", expires_at: "2027-01-01T00:00:00Z" }),
  // spec 016: ofertas de empleo
  job_offers: async () => ({ title: "Oferta", company: "Acme", source: "linkedin", dedupe_key: "acme|oferta|linkedin" }),
  // spec 018: empresas cercanas (place_id único por usuario)
  job_companies: async () => ({ place_id: `place-${uid()}`, name: "Empresa", lat: 37.96, lng: -4.55, distance_km: 0 }),
};

/** Tablas cuya clave no es `id` (y que no tienen `created_at`). */
const KEYS: Record<string, string[]> = { habit_logs: ["habit_id", "day"] };
export const keyOf = (table: string) => KEYS[table] ?? ["id"];

/** Columna que cambian los tests de actualización. */
export const touchOf = (table: string): Fields => (KEYS[table] ? { day: "2000-01-01" } : { created_at: "2000-01-01T00:00:00Z" });

/** Crea la fila mínima (y sus padres) con el cliente de un usuario y devuelve su clave. */
export async function insertRow(db: SupabaseClient, table: string): Promise<Fields> {
  const factory = MINIMAL_ROWS[table];
  if (!factory) throw new Error(`Falta la fila mínima de ${table} en tests/support/tables.ts`);
  const columns = keyOf(table).join(", ");
  const { data, error } = await db.from(table).insert(await factory(db)).select(columns).single();
  if (error) throw new Error(`No se pudo crear la fila mínima de ${table}: ${error.message}`);
  return data as unknown as Fields;
}

/** Como insertRow, para las tablas con `id`. */
export const insertMinimal = async (db: SupabaseClient, table: string) => (await insertRow(db, table)) as { id: string };
