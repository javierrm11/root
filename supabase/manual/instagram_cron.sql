-- ════════════════════════════════════════════════════════════════════
-- root · Programador de Instagram (spec 026). SE EJECUTA A MANO, una vez,
-- en Supabase → SQL Editor, después de la migración y de subir el código.
-- Usa el mismo secreto que el de LinkedIn (supabase/manual/linkedin_cron.sql):
-- ejecuta antes aquel si aún no lo has hecho.
--
-- ANTES DE EJECUTARLO: comprueba que la dirección es la de tu app.
-- ════════════════════════════════════════════════════════════════════

-- Cada 5 minutos, y solo llama a root si hay algún post cuya hora ha llegado.
select cron.schedule(
  'root-instagram',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://root-six-navy.vercel.app/api/cron/instagram',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'root_cron_secret')
    ),
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.instagram_posts where published_at is null and scheduled_at <= now());
  $$
);

-- Para quitarlo:  select cron.unschedule('root-instagram');
