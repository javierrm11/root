-- ════════════════════════════════════════════════════════════════════
-- root · Quitar las flashcards (spec 008)
-- La tabla public.flashcards se queda sin usar (decisión del usuario, DP-1);
-- solo desaparece el tipo de tarea «flashcards» del plan de exámenes.
-- ════════════════════════════════════════════════════════════════════

-- Las tareas que lo tuvieran pasan a «repasar»
update public.study_tasks set kind = 'repasar' where kind = 'flashcards';

-- Postgres no deja quitar un valor de un enum: se crea el tipo nuevo y se cambia la columna
alter type public.study_task_kind rename to study_task_kind_old;
create type public.study_task_kind as enum ('estudiar', 'ejercicios', 'repasar', 'simulacro', 'otro');

alter table public.study_tasks alter column kind drop default;
alter table public.study_tasks
  alter column kind type public.study_task_kind using kind::text::public.study_task_kind;
alter table public.study_tasks alter column kind set default 'estudiar';

drop type public.study_task_kind_old;
