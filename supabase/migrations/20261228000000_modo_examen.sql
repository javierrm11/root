-- ════════════════════════════════════════════════════════════════════
-- root · Estudios: modo examen (spec 019)
-- Una tercera modalidad de tanda, «examen»: sin solución ni respuestas en la
-- app, con la nota sobre 10 que pone Claude al corregir las fotos del examen
-- (practice_sets.score, feedback y corrected_at) y un comentario por ejercicio
-- (practice_items.feedback). Los criterios del profesor van en
-- practice_items.solution, sin mandarse al navegador.
-- El valor nuevo del enum no se usa en esta migración (Postgres no lo permite
-- dentro de la misma transacción): ningún check, default ni política lo nombra.
-- Migración aditiva.
-- Bajada: quitar las columnas; un valor de enum no se puede quitar (queda sin uso).
-- ════════════════════════════════════════════════════════════════════
alter type public.practice_mode add value if not exists 'examen';

alter table public.practice_sets
  add column score        numeric(3,1) check (score is null or (score >= 0 and score <= 10)),
  add column feedback     text check (feedback is null or char_length(feedback) <= 4000),
  add column corrected_at timestamptz;

alter table public.practice_items
  add column feedback text check (feedback is null or char_length(feedback) <= 1500);
