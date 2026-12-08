-- ════════════════════════════════════════════════════════════════════
-- root · Currículum con recomendaciones de Claude (spec 013)
-- Un solo CV por usuario (el PDF va en {user_id}/curriculum/ del bucket
-- «files») y las recomendaciones que guarda Claude, que se quedan aunque
-- se cambie o se borre el CV.
-- ════════════════════════════════════════════════════════════════════
create table public.resumes (
  like private.owned including all,
  file_path   text not null,
  file_name   text not null,
  content_md  text,
  uploaded_at timestamptz not null default now(),
  unique (user_id)
);

create table public.resume_advice (
  like private.owned including all,
  kind  text not null check (kind in ('mejora', 'oferta', 'aprender')),
  title text not null check (char_length(title) between 1 and 120),
  body  text not null check (char_length(body) between 1 and 30000)
);

select private.setup_owned_table(t)
from unnest(array['public.resumes', 'public.resume_advice']::regclass[]) as t;
