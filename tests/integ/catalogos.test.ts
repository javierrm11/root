// Los catálogos de constants.ts deben coincidir con los enums de Postgres (CLAUDE.md, «Catálogos»).
import { describe, expect, it } from "vitest";
import * as C from "@/lib/constants";
import { withPg } from "../support/db";

const PAIRS: Record<string, readonly string[]> = {
  tone: C.keysOf(C.SUBJECT_TONES),
  cover_pattern: C.keysOf(C.COVER_PATTERNS),
  file_kind: C.keysOf(C.FILE_KINDS),
  file_status: C.keysOf(C.FILE_STATUS),
  exam_kind: C.keysOf(C.EXAM_KINDS),
  education_kind: C.keysOf(C.EDUCATION_KINDS),
  education_level: C.keysOf(C.EDUCATION_LEVELS),
  agenda_category: C.keysOf(C.AGENDA_CATEGORIES),
  inbox_kind: C.keysOf(C.INBOX_KINDS),
  project_status: C.keysOf(C.PROJECT_STATUS),
  project_scope: C.keysOf(C.SCOPES),
  feature_column: C.keysOf(C.FEATURE_COLUMNS),
  level: C.keysOf(C.LEVELS),
  invoice_status: C.keysOf(C.INVOICE_STATUS),
  expense_category: C.keysOf(C.EXPENSE_CATEGORIES),
  video_stage: C.keysOf(C.VIDEO_STAGES),
  video_format: C.keysOf(C.VIDEO_FORMATS),
  photo_angle: C.keysOf(C.PHOTO_ANGLES),
  goal_metric: C.keysOf(C.GOAL_METRICS),
  exercise_status: C.keysOf(C.EXERCISE_STATUS),
  practice_mode: C.keysOf(C.PRACTICE_MODES),
  study_task_kind: C.keysOf(C.STUDY_TASK_KINDS),
  set_kind: C.keysOf(C.SET_KINDS),
  // spec 016: ofertas de empleo (la gravedad de «Te falta» va dentro de un jsonb: no es un enum de Postgres)
  job_source: C.keysOf(C.JOB_SOURCES),
  job_status: C.keysOf(C.JOB_STATUS),
  job_verdict: C.keysOf(C.JOB_VERDICTS),
  // spec 018: estado de cada empresa cercana (pendiente, enviada, descartada)
  company_status: C.keysOf(C.COMPANY_STATUS),
};
/** Enums internos que no tienen catálogo en la app (no se eligen en ninguna pantalla). */
const INTERNAL = new Set(["file_text_source"]);
/** Enums cuyo orden importa (el pipeline de vídeos). */
const ORDERED = new Set(["video_stage"]);

const enums = await withPg(async (c) => {
  const { rows } = await c.query<{ name: string; values: string[] }>(`
    select t.typname as name, array_agg(e.enumlabel::text order by e.enumsortorder) as values
      from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public' group by t.typname`);
  return new Map(rows.map((r) => [r.name, r.values]));
});

describe("catálogos frente a Postgres (CA-34)", () => {
  it("no hay enums de Postgres sin catálogo", () => {
    expect([...enums.keys()].filter((name) => !PAIRS[name] && !INTERNAL.has(name))).toEqual([]);
  });

  it.each(Object.keys(PAIRS))("%s coincide", (name) => {
    const db = enums.get(name);
    expect(db, `falta el enum ${name} en Postgres`).toBeDefined();
    if (ORDERED.has(name)) expect([...PAIRS[name]]).toEqual(db);
    else expect([...PAIRS[name]].sort()).toEqual([...db!].sort());
  });

  it("IDEA_CRITERIA coincide con las columnas score10 de ideas", async () => {
    const columns = await withPg(async (c) => {
      const { rows } = await c.query<{ name: string }>(`
        select a.attname as name from pg_attribute a
         where a.attrelid = 'public.ideas'::regclass and a.atttypid = 'public.score10'::regtype and not a.attisdropped`);
      return rows.map((r) => r.name).sort();
    });
    expect(C.IDEA_CRITERIA.map((c) => c.key).sort()).toEqual(columns);
  });
});

// ─── Spec 019: modo examen ──────────────────────────────────────────

describe("modo examen (spec 019, CA-1)", () => {
  it("CA-1: el enum practice_mode de Postgres tiene test, desarrollo y examen, igual que PRACTICE_MODES", () => {
    expect([...(enums.get("practice_mode") ?? [])].sort()).toEqual(["desarrollo", "examen", "test"]);
    expect(C.keysOf(C.PRACTICE_MODES)).toEqual(["test", "desarrollo", "examen"]);
    expect((C.PRACTICE_MODES as Record<string, { label: string }>).examen?.label).toBe("Examen");
  });
});
