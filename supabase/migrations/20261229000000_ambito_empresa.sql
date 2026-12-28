-- Spec 021: proyectos e ideas personales o de la empresa.
-- Aplicar ANTES de subir el código: las pantallas filtran por `scope`.

create type public.project_scope as enum ('personal', 'empresa');

alter table public.projects add column scope public.project_scope not null default 'personal';
alter table public.ideas add column scope public.project_scope not null default 'personal';

-- Lo que ya tiene cliente o facturas es trabajo de la empresa; el resto se queda en personal.
update public.projects p
   set scope = 'empresa'
 where p.client_id is not null
    or exists (select 1 from public.invoices i where i.project_id = p.id);
