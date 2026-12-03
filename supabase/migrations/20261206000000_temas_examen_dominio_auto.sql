-- ════════════════════════════════════════════════════════════════════
-- root · Temas de cada examen y dominio automático (spec 010)
-- El dominio de cada tema se calcula al leer (features/estudios/mastery.ts);
-- topics.mastery solo cuenta si se fijó a mano (mastery_manual).
-- Cada examen guarda los temas que entran; vacío = todos los de la asignatura.
-- ════════════════════════════════════════════════════════════════════

-- Dominio fijado a mano (D-029): solo vuelve a automático con el botón o con mastery: null por MCP
alter table public.topics
  add column mastery_manual boolean not null default false;

-- Temas que entran en el examen (D-028). Sin FK: los ids de temas borrados se ignoran al leer
alter table public.exams
  add column topic_ids uuid[] not null default '{}';

-- Temas que ya existen (D-030): pasan a mano los que no tienen ninguna señal del dominio
-- automático (tipos de ejercicio, contenidos ni boletines) y tienen dominio mayor que 0.
-- El resto se queda en automático (el valor por defecto).
-- Con p_topic_ids nulo recorre todos los temas; con una lista, solo esos (lo usan los tests).
create or replace function private.backfill_mastery_manual(p_topic_ids uuid[] default null)
returns void
language sql
set search_path = ''
as $$
  update public.topics t
     set mastery_manual = true
   where t.mastery > 0
     and (p_topic_ids is null or t.id = any (p_topic_ids))
     and not exists (select 1 from public.exercise_types e where e.topic_id = t.id)
     and not exists (select 1 from public.topic_contents c where c.topic_id = t.id)
     and not exists (
       select 1 from public.study_files f where f.topic_id = t.id and f.kind = 'boletin'
     );
$$;

-- Solo para migraciones y tests (postgres): nadie la llama desde la API
revoke execute on function private.backfill_mastery_manual(uuid[]) from public, anon, authenticated;

select private.backfill_mastery_manual();
