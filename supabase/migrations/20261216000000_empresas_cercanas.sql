-- ════════════════════════════════════════════════════════════════════
-- root · Empleo: empresas cercanas a las que enviar el CV (spec 018)
-- Una fila por empresa de tecnología y digitales que Google Places encuentra
-- alrededor de Villafranca de Córdoba, con su distancia en línea recta. El
-- usuario las marca como enviadas o descartadas; Claude escribe por MCP el
-- correo de cada una (email_*). Los datos de Google (web, teléfono y
-- coordenadas) se refrescan al volver a buscar: solo place_id es indefinido.
-- Migración aditiva.
-- Bajada: drop table public.job_companies; drop type public.company_status;
-- ════════════════════════════════════════════════════════════════════
create type public.company_status as enum ('pendiente', 'enviada', 'descartada');

create table public.job_companies (
  like private.owned including all,
  place_id      text not null check (char_length(place_id) between 1 and 300),
  name          text not null check (char_length(name) between 1 and 200),
  address       text check (address is null or char_length(address) <= 300),
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  distance_km   numeric(6,1) not null check (distance_km >= 0),
  website       text check (website is null or char_length(website) <= 500),
  phone         text check (phone is null or char_length(phone) <= 60),
  maps_url      text check (maps_url is null or char_length(maps_url) <= 500),
  status        public.company_status not null default 'pendiente',
  sent_at       timestamptz,
  email_to      text check (email_to is null or char_length(email_to) <= 200),
  email_subject text check (email_subject is null or char_length(email_subject) <= 200),
  email_body    text check (email_body is null or char_length(email_body) <= 3000),
  email_at      timestamptz,
  fetched_at    timestamptz not null default now(),
  unique (user_id, place_id)
);
select private.setup_owned_table('public.job_companies');
create index job_companies_next_idx on public.job_companies (user_id, status, distance_km);
