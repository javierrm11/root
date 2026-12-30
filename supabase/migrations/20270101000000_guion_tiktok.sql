-- ════════════════════════════════════════════════════════════════════
-- root · Ideas de la víspera y guion de TikTok (spec 025)
-- Claude deja 5 ideas para cada día de vídeo («proposed_for»), el usuario
-- elige una y Claude escribe el guion por partes («scenes»).
-- ════════════════════════════════════════════════════════════════════

-- Días de la semana en los que se sube vídeo (lunes = 0).
-- null = sin elegir: al dueño le valen lunes, miércoles y viernes; a los demás, ninguno.
alter table public.settings
  add column tiktok_days smallint[] check (tiktok_days <@ '{0,1,2,3,4,5,6}'::smallint[]);

alter table public.content_ideas
  add column proposed_for date, -- día de vídeo para el que la propuso Claude (null = del banco)
  add column reason       text check (char_length(reason) <= 400),
  add column dismissed    boolean not null default false; -- sustituida por otra tanda de ideas
create index on public.content_ideas (user_id, proposed_for);

alter table public.videos
  add column scenes    jsonb check (scenes is null or jsonb_typeof(scenes) = 'array'),
  add column prep      text[] not null default '{}', -- qué tener listo antes de grabar
  add column caption   text check (char_length(caption) <= 2200),
  add column script_at timestamptz;
