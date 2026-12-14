-- ════════════════════════════════════════════════════════════════════
-- root · Ofertas: correo para enviar el CV y CV adaptado en texto (spec 017)
-- Migración aditiva: solo añade columnas a job_offers.
--   · email_*: dirección, asunto y mensaje para mandar el CV a la empresa.
--   · cv_text: el CV adaptado en texto (Markdown). El PDF ya no se guarda en la
--     app, lo crea Claude en el chat. `cv_path` y su check se quedan sin uso
--     (se limpian en otra spec).
-- Bajada: alter table public.job_offers drop column de las cinco.
-- ════════════════════════════════════════════════════════════════════
alter table public.job_offers
  add column email_to      text check (email_to is null or char_length(email_to) <= 200),
  add column email_subject text check (email_subject is null or char_length(email_subject) <= 200),
  add column email_body    text check (email_body is null or char_length(email_body) <= 3000),
  add column email_at      timestamptz,
  add column cv_text       text check (cv_text is null or char_length(cv_text) <= 20000);
