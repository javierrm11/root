-- ════════════════════════════════════════════════════════════════════
-- root · Empleo: radar de ofertas, encaje y CV adaptado (spec 016)
-- Una fila por oferta: lo que guarda Claude (título, empresa, enlace…), su
-- valoración de encaje con el CV, el CV adaptado en PDF (Storage) y el guion
-- de la llamada. Todo va en la misma fila porque es de uno a uno con la oferta.
-- Las escribe Claude por MCP; el usuario cambia el estado, añade o borra.
-- ════════════════════════════════════════════════════════════════════
create type public.job_source  as enum ('linkedin', 'infojobs', 'indeed', 'otro', 'correo', 'telefono');
create type public.job_status  as enum ('nueva', 'aplicada', 'descartada');
create type public.job_verdict as enum ('aplicar', 'adaptar', 'descartar');

create table public.job_offers (
  like private.owned including all,
  title           text not null check (char_length(title) between 1 and 160),
  company         text not null check (char_length(company) between 1 and 120),
  source          public.job_source not null,
  status          public.job_status not null default 'nueva',
  -- Para no repetir ofertas: la URL sin rastreo o empresa + título + fuente (offerKey).
  dedupe_key      text not null,
  url             text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  location        text check (location is null or char_length(location) <= 160),
  salary          text check (salary is null or char_length(salary) <= 120),
  description     text check (description is null or char_length(description) <= 8000),
  contact         text check (contact is null or char_length(contact) <= 200),
  posted_on       date,
  -- Valoración de Claude (se sustituye entera cada vez).
  match_score     smallint check (match_score between 0 and 100),
  match_verdict   public.job_verdict,
  match_summary   text check (match_summary is null or char_length(match_summary) <= 600),
  match_fits      jsonb not null default '[]',
  match_gaps      jsonb not null default '[]',
  match_mismatch  jsonb not null default '[]',
  match_advice    text check (match_advice is null or char_length(match_advice) <= 600),
  rated_at        timestamptz,
  -- Fecha de subida del CV (resumes.uploaded_at) con el que se valoró: avisa cuando el CV cambia.
  rated_resume_at timestamptz,
  -- CV adaptado: PDF en {user_id}/ofertas/ y carta opcional.
  cv_path         text unique check (cv_path is null or cv_path like user_id::text || '/ofertas/%'),
  cv_letter       text check (cv_letter is null or char_length(cv_letter) <= 3000),
  cv_at           timestamptz,
  -- Guion de la llamada (Markdown).
  call_script     text check (call_script is null or char_length(call_script) <= 12000),
  call_script_at  timestamptz,
  unique (user_id, dedupe_key)
);
create index on public.job_offers (user_id, status, match_score desc nulls last);
select private.setup_owned_table('public.job_offers');
