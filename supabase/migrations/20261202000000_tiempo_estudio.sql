-- ════════════════════════════════════════════════════════════════════
-- root · Tiempo de estudio (spec 005)
-- 'auto': un registro por visita a una asignatura o tema, que se va sumando.
-- 'manual': el cronómetro; ended_at a null mientras está en marcha (uno por usuario).
-- ════════════════════════════════════════════════════════════════════
create table public.study_sessions (
  like private.owned including all,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  topic_id   uuid references public.topics (id) on delete set null,
  day        date not null,
  seconds    integer not null default 0 check (seconds between 0 and 86400),
  source     text not null check (source in ('auto', 'manual')),
  started_at timestamptz not null default now(),
  ended_at   timestamptz
);
create index on public.study_sessions (user_id, day);

select private.setup_owned_table('public.study_sessions');

create unique index study_sessions_one_timer on public.study_sessions (user_id) where source = 'manual' and ended_at is null;
