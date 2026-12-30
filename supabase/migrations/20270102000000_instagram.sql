-- ════════════════════════════════════════════════════════════════════
-- root · Publicaciones de Instagram para vender (spec 026)
-- Las escribe Claude; el usuario las programa y root las publica.
-- Las columnas de estado son las mismas que en linkedin_posts (spec 023).
-- ════════════════════════════════════════════════════════════════════
create table public.instagram_posts (
  like private.owned including all,
  title         text not null check (char_length(title) between 1 and 120),
  service       text not null default 'general' check (char_length(service) <= 40), -- lo valida la app
  body          text not null check (char_length(body) between 1 and 2200), -- con sus hashtags
  image_paths   text[] not null check (cardinality(image_paths) between 1 and 10),
  image_alts    text[] not null default '{}',
  publish_date  date not null,
  publish_time  time not null,
  reason        text check (char_length(reason) <= 300),
  published_at  timestamptz,
  scheduled_at  timestamptz,
  claimed_at    timestamptz,
  publish_error text check (char_length(publish_error) <= 300),
  permalink     text
);
create index on public.instagram_posts (user_id, publish_date);
create index on public.instagram_posts (scheduled_at) where published_at is null;

create table public.instagram_accounts (
  like private.owned including all,
  name       text not null check (char_length(name) <= 200),
  ig_user_id text not null,
  token      text not null, -- cifrado
  expires_at timestamptz not null,
  unique (user_id)
);

select private.setup_owned_table(t)
from unnest(array['public.instagram_posts', 'public.instagram_accounts']::regclass[]) as t;
