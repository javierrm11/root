-- ════════════════════════════════════════════════════════════════════
-- root · Series personalizadas en el gym (spec 009)
-- Cada ejercicio de una rutina tiene su plan serie a serie (peso, repeticiones y tipo).
-- ════════════════════════════════════════════════════════════════════

-- Debe coincidir con SET_KINDS de src/lib/constants.ts
create type public.set_kind as enum ('normal', 'calentamiento');

-- Plan de una serie dentro de un ejercicio de rutina
create table public.routine_sets (
  like private.owned including all,
  routine_exercise_id uuid not null references public.routine_exercises (id) on delete cascade,
  set_no    smallint not null check (set_no between 1 and 20),
  weight_kg numeric(6, 2) check (weight_kg >= 0),           -- vacío = peso corporal
  reps      text not null default '8' check (char_length(reps) between 1 and 10), -- "8", "6-8", "fallo"
  kind      public.set_kind not null default 'normal',
  unique (routine_exercise_id, set_no)
);
select private.setup_owned_table('public.routine_sets');

-- En el entreno, cada serie recuerda su tipo y la repetición objetivo del plan
alter table public.workout_sets
  add column kind public.set_kind not null default 'normal',
  add column target_reps text check (char_length(target_reps) between 1 and 10);

-- Las rutinas que ya existen: «3 × 8» pasa a tres series de 8 repeticiones, sin peso
insert into public.routine_sets (user_id, routine_exercise_id, set_no, reps)
select re.user_id, re.id, n, left(re.reps, 10)
  from public.routine_exercises re, generate_series(1, re.sets) as n;

alter table public.routine_exercises drop column sets, drop column reps;
