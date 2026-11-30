-- ════════════════════════════════════════════════════════════════════
-- root · Valoración de Claude en las ideas de proyecto (spec 001)
-- Solo la última valoración: análisis, sus 7 notas, la fecha y la huella
-- de lo que leyó (título y descripción), para avisar si la idea cambia.
-- ════════════════════════════════════════════════════════════════════
alter table public.ideas
  add column claude_review       text check (char_length(claude_review) <= 20000),
  add column claude_scores       jsonb check (jsonb_typeof(claude_scores) = 'object'),
  add column claude_review_at    timestamptz,
  add column claude_review_basis text,
  add constraint ideas_claude_review_all_or_none check (
    (claude_review is null) = (claude_scores is null)
    and (claude_review is null) = (claude_review_at is null)
  );
