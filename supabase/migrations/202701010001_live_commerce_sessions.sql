-- Fatia 1: Live Commerce nativo no ATTUAL ONE (reaproveita catálogo, produtos e pedidos reais).
-- Zero duplicação de estoque/catálogo. RLS estrito por empresa (public.is_company_member).
begin;

create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 140),
  status text not null default 'draft' check (status in ('draft', 'live', 'paused', 'ended')),
  highlighted_product_id uuid references public.products(id) on delete set null,
  stream_url text check (
    stream_url is null
    or (char_length(stream_url) <= 500 and stream_url ~* '^https://')
  ),
  revision integer not null default 1 check (revision >= 1),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_live_sessions_company_status
  on public.live_sessions (company_id, status, updated_at desc)
  where deleted_at is null;

create table if not exists public.live_session_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  event_type text not null check (event_type in ('visit', 'click', 'add_to_cart', 'order')),
  created_at timestamptz not null default now()
);

create index if not exists idx_live_session_events_session_type
  on public.live_session_events (session_id, event_type, created_at desc);

alter table public.orders
  add column if not exists live_session_id uuid references public.live_sessions(id) on delete set null;

create index if not exists idx_orders_live_session_id
  on public.orders (live_session_id)
  where live_session_id is not null;

alter table public.live_sessions enable row level security;
alter table public.live_session_events enable row level security;

-- Políticas de live_sessions (membros da empresa autenticados)
drop policy if exists live_sessions_select_member on public.live_sessions;
create policy live_sessions_select_member
  on public.live_sessions
  for select
  to authenticated
  using (public.is_company_member(company_id));

drop policy if exists live_sessions_insert_member on public.live_sessions;
create policy live_sessions_insert_member
  on public.live_sessions
  for insert
  to authenticated
  with check (public.is_company_member(company_id));

drop policy if exists live_sessions_update_member on public.live_sessions;
create policy live_sessions_update_member
  on public.live_sessions
  for update
  to authenticated
  using (public.is_company_member(company_id))
  with check (public.is_company_member(company_id));

drop policy if exists live_sessions_delete_member on public.live_sessions;
create policy live_sessions_delete_member
  on public.live_sessions
  for delete
  to authenticated
  using (public.is_company_member(company_id));

-- Políticas de live_session_events (leitura/gestão por membros da empresa; escrita pública só via API service_role)
drop policy if exists live_session_events_select_member on public.live_session_events;
create policy live_session_events_select_member
  on public.live_session_events
  for select
  to authenticated
  using (public.is_company_member(company_id));

drop policy if exists live_session_events_insert_member on public.live_session_events;
create policy live_session_events_insert_member
  on public.live_session_events
  for insert
  to authenticated
  with check (public.is_company_member(company_id));

revoke all on table public.live_sessions from public, anon;
grant select, insert, update, delete on table public.live_sessions to authenticated;
grant all on table public.live_sessions to service_role;

revoke all on table public.live_session_events from public, anon;
grant select, insert on table public.live_session_events to authenticated;
grant all on table public.live_session_events to service_role;

commit;
