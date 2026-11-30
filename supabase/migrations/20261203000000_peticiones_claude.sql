-- ════════════════════════════════════════════════════════════════════
-- root · Peticiones a Claude usadas (spec 006)
-- Las 10 últimas de cada tipo (tipos de ejercicio, guías y tandas): lo elegido
-- en el formulario, sin ids, para repetirlas en cualquier ejercicio.
-- ════════════════════════════════════════════════════════════════════
create table public.claude_requests (
  like private.owned including all,
  kind    text not null check (kind in ('types', 'guide', 'practice')),
  options jsonb not null default '{}' check (jsonb_typeof(options) = 'object'),
  extra   text not null default '' check (char_length(extra) <= 4000),
  used_at timestamptz not null default now()
);
create index on public.claude_requests (user_id, kind, used_at desc);

select private.setup_owned_table('public.claude_requests');
