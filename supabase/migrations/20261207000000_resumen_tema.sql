-- ════════════════════════════════════════════════════════════════════
-- root · Resumen del tema, escrito por Claude (spec 011)
-- topics.summary y summary_at ya existen (fase 5): no se tocan.
-- Las figuras pueden colgar de un tema (para su resumen) en vez de un tipo.
-- Compatible con el código anterior: solo relaja un not null, añade una
-- columna nula y amplía un check (las figuras de hoy tienen todas tipo).
-- Antes de aplicarla en producción, comprueba el nombre del check:
--   select conname from pg_constraint
--   where conrelid = 'public.claude_requests'::regclass and contype = 'c';
-- ════════════════════════════════════════════════════════════════════

-- Figuras colgadas de un tema (para su resumen) además de las de un tipo de ejercicio
alter table public.study_figures
  alter column exercise_type_id drop not null,
  add column topic_id uuid references public.topics (id) on delete cascade,
  add constraint study_figures_one_owner check (num_nonnulls(exercise_type_id, topic_id) = 1);
create index on public.study_figures (topic_id);

-- «Usados antes» también para los resúmenes
alter table public.claude_requests
  drop constraint claude_requests_kind_check,
  add constraint claude_requests_kind_check check (kind in ('types', 'guide', 'practice', 'summary'));

comment on column public.topics.summary is 'Resumen del tema en Markdown; lo escribe Claude por MCP (spec 011)';
