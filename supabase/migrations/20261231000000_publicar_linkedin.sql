-- ════════════════════════════════════════════════════════════════════
-- root · Publicar en LinkedIn desde root (spec 023)
-- El usuario programa un post («scheduled_at») y el programador lo publica
-- a su hora. «claimed_at» es la reserva que evita publicarlo dos veces.
-- La conexión de cada usuario guarda su permiso de LinkedIn, cifrado.
-- ════════════════════════════════════════════════════════════════════
alter table public.linkedin_posts
  add column scheduled_at  timestamptz,
  add column claimed_at    timestamptz,
  add column publish_error text check (publish_error is null or char_length(publish_error) <= 300),
  add column linkedin_urn  text;

create index on public.linkedin_posts (scheduled_at) where published_at is null;

create table public.linkedin_accounts (
  like private.owned including all,
  name       text not null check (char_length(name) <= 200),
  member_urn text not null,
  token      text not null,
  expires_at timestamptz not null,
  unique (user_id)
);
select private.setup_owned_table('public.linkedin_accounts');
