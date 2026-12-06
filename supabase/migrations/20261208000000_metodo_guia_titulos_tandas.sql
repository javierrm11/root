-- Título de cada tanda de práctica (lo pone Claude)
alter table public.practice_sets
  add column title text check (title is null or char_length(title) between 1 and 120);

-- De quién es el método de la guía: la profesora o Claude, y de dónde sale
alter table public.exercise_types
  add column guide_method text check (guide_method in ('profesora', 'claude')),
  add column guide_source text check (guide_source is null or char_length(guide_source) <= 300);

comment on column public.exercise_types.guide_method is 'Método de la guía: profesora (de su teoría) o claude (a su manera) (spec 012)';
