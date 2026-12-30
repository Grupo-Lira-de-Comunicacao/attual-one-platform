-- Cadastro de motoboys por empresa (área Motoboys dentro de Entregas) com privacidade LGPD:
-- - WhatsApp/telefone pessoal fica restrito ao painel interno da loja (nunca exibido ao cliente).
-- - Instagram é opcional e só exibido publicamente quando show_instagram_publicly = true.
begin;

create table if not exists public.delivery_drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2 and char_length(name) <= 120),
  phone text check (phone is null or char_length(phone) <= 40),
  photo_url text check (photo_url is null or char_length(photo_url) <= 200000),
  vehicle_model text check (vehicle_model is null or char_length(vehicle_model) <= 80),
  vehicle_color text check (vehicle_color is null or char_length(vehicle_color) <= 40),
  vehicle_plate text check (vehicle_plate is null or char_length(vehicle_plate) <= 20),
  instagram text check (instagram is null or char_length(instagram) <= 60),
  show_instagram_publicly boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_delivery_drivers_company_active
  on public.delivery_drivers (company_id, active, name);

alter table public.deliveries
  add column if not exists driver_id uuid references public.delivery_drivers(id) on delete set null;

create index if not exists idx_deliveries_driver_id
  on public.deliveries (driver_id)
  where driver_id is not null;

alter table public.delivery_drivers enable row level security;

drop policy if exists delivery_drivers_select_member on public.delivery_drivers;
create policy delivery_drivers_select_member
  on public.delivery_drivers
  for select
  to authenticated
  using (public.is_company_member(company_id));

drop policy if exists delivery_drivers_insert_member on public.delivery_drivers;
create policy delivery_drivers_insert_member
  on public.delivery_drivers
  for insert
  to authenticated
  with check (public.is_company_member(company_id));

drop policy if exists delivery_drivers_update_member on public.delivery_drivers;
create policy delivery_drivers_update_member
  on public.delivery_drivers
  for update
  to authenticated
  using (public.is_company_member(company_id))
  with check (public.is_company_member(company_id));

drop policy if exists delivery_drivers_delete_member on public.delivery_drivers;
create policy delivery_drivers_delete_member
  on public.delivery_drivers
  for delete
  to authenticated
  using (public.is_company_member(company_id));

revoke all on table public.delivery_drivers from public, anon;
grant select, insert, update, delete on table public.delivery_drivers to authenticated;
grant all on table public.delivery_drivers to service_role;

commit;
