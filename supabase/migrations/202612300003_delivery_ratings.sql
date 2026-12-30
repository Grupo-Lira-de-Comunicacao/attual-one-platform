-- Avaliação estilo Uber na tela pública "SIGA SUA ENTREGA" (1–5 estrelas + tags rápidas + comentário).
-- Uma única avaliação por entrega concluída. Escrita pública ocorre somente via API server-side
-- autenticada pelo public_tracking_token.
begin;

create table if not exists public.delivery_ratings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  delivery_id uuid not null unique references public.deliveries(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  tags text[] not null default '{}',
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_delivery_ratings_company_created
  on public.delivery_ratings (company_id, created_at desc);

alter table public.delivery_ratings enable row level security;

drop policy if exists delivery_ratings_select_member on public.delivery_ratings;
create policy delivery_ratings_select_member
  on public.delivery_ratings
  for select
  to authenticated
  using (public.is_company_member(company_id));

revoke all on table public.delivery_ratings from public, anon;
grant select on table public.delivery_ratings to authenticated;
grant all on table public.delivery_ratings to service_role;

commit;
