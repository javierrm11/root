-- ════════════════════════════════════════════════════════════════════
-- root · Publicaciones de LinkedIn (spec 015)
-- Una fila por post: título, texto listo para pegar, imagen opcional que
-- dibuja Claude (PNG en Storage), día y hora recomendados y, si ya se
-- publicó, cuándo. Las escribe Claude por MCP; el usuario las marca o borra.
-- ════════════════════════════════════════════════════════════════════
create table public.linkedin_posts (
  like private.owned including all,
  title        text not null check (char_length(title) between 1 and 120),
  body         text not null check (char_length(body) between 1 and 3000),
  image_path   text unique check (image_path is null or image_path like user_id::text || '/linkedin/%'),
  image_alt    text check (image_alt is null or char_length(image_alt) <= 300),
  publish_date date not null,
  publish_time time not null,
  reason       text check (reason is null or char_length(reason) <= 300),
  published_at timestamptz
);
create index on public.linkedin_posts (publish_date);
select private.setup_owned_table('public.linkedin_posts');
