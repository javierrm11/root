-- ════════════════════════════════════════════════════════════════════
-- root · Figuras de Claude en guías y ejercicios (spec 004)
-- PNG en Storage ({user_id}/figuras/…): recortes del boletín o dibujos.
-- En el Markdown se citan como ![descripción](figura:<id>).
-- ════════════════════════════════════════════════════════════════════
create table public.study_figures (
  like private.owned including all,
  exercise_type_id uuid not null references public.exercise_types (id) on delete cascade,
  storage_path     text not null unique,
  description      text not null check (char_length(description) between 1 and 200),
  source           text not null check (source in ('recorte', 'dibujo'))
);
create index on public.study_figures (exercise_type_id);

select private.setup_owned_table('public.study_figures');
