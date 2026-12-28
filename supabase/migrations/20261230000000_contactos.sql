-- Spec 022: a quién llamar (para vender o buscar trabajo), en qué fase está y las llamadas hechas.
-- Aplicar ANTES de subir el código.

create table public.contacts (
  like private.owned including all,
  name      text not null check (char_length(name) between 1 and 160),
  kind      text not null default 'venta' check (kind in ('venta', 'trabajo')),
  -- La fase la valida la app (features/proyectos/contacts.ts), para cambiar las fases sin migración.
  stage     text not null default 'por_llamar' check (char_length(stage) <= 40),
  phone     text check (char_length(phone) <= 40),
  web       text check (char_length(web) <= 300),
  next_call date,
  notes     text check (char_length(notes) <= 8000)
);
select private.setup_owned_table('public.contacts');

create table public.contact_calls (
  like private.owned including all,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  day        date not null
);
select private.setup_owned_table('public.contact_calls');
create index on public.contact_calls (contact_id);
create index on public.contact_calls (user_id, day);
