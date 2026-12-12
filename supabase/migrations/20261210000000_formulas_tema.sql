-- ════════════════════════════════════════════════════════════════════
-- root · Fórmulas del tema (spec 014)
-- Una fila por fórmula (título, LaTeX a pelo y explicación breve). Las
-- escribe Claude por MCP o el usuario a mano; caen con el tema.
-- ════════════════════════════════════════════════════════════════════
create table public.topic_formulas (
  like private.owned including all,
  topic_id    uuid not null references public.topics (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  formula     text not null check (char_length(formula) between 1 and 2000),
  explanation text check (explanation is null or char_length(explanation) <= 600),
  position    integer not null default 0
);
create index on public.topic_formulas (topic_id, position);
select private.setup_owned_table('public.topic_formulas');
