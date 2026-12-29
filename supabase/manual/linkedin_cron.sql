-- ════════════════════════════════════════════════════════════════════
-- root · Programador de LinkedIn (spec 023). SE EJECUTA A MANO, una vez,
-- en Supabase → SQL Editor, después de la migración y de subir el código.
-- No es una migración: lleva la dirección de tu app y tu CRON_SECRET.
--
-- ANTES DE EJECUTARLO:
--   1. Cambia PEGA_AQUI_TU_CRON_SECRET por el valor de CRON_SECRET de Vercel.
--   2. Comprueba que la dirección es la de tu app.
-- NO guardes este archivo con el secreto escrito.
-- ════════════════════════════════════════════════════════════════════
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- El secreto queda cifrado en Vault, no dentro de la tarea.
select vault.create_secret('PEGA_AQUI_TU_CRON_SECRET', 'root_cron_secret');

-- Cada 5 minutos, y solo llama a root si hay algún post cuya hora ha llegado.
select cron.schedule(
  'root-linkedin',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://root-six-navy.vercel.app/api/cron/linkedin',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'root_cron_secret')
    ),
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.linkedin_posts where published_at is null and scheduled_at <= now());
  $$
);

-- Para quitarlo:  select cron.unschedule('root-linkedin');
-- Para cambiar el secreto:  select vault.update_secret(id, 'NUEVO') from vault.secrets where name = 'root_cron_secret';
