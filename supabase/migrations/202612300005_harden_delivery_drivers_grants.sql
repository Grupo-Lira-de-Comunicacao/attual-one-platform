-- Hardening da migration 202612300004_delivery_drivers.sql (achado do preflight ATLAS v4):
-- 1. Concede UPDATE apenas na coluna driver_id de public.deliveries ao papel authenticated
--    (preservando o modelo de privilégios granulares por coluna em produção).
-- 2. Impede vínculo entre empresas diferentes (driver_id de outra empresa).
begin;

grant update (driver_id) on table public.deliveries to authenticated;

create or replace function public.enforce_delivery_driver_same_company()
returns trigger
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_driver_company uuid;
begin
  if new.driver_id is null then
    return new;
  end if;

  select d.company_id into v_driver_company
  from public.delivery_drivers d
  where d.id = new.driver_id;

  if v_driver_company is null then
    raise exception 'DELIVERY_DRIVER_NOT_FOUND';
  end if;

  if v_driver_company <> new.company_id then
    raise exception 'DELIVERY_DRIVER_WRONG_COMPANY';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_delivery_driver_same_company() from public, anon;
grant execute on function public.enforce_delivery_driver_same_company() to authenticated, service_role;

drop trigger if exists trg_deliveries_driver_same_company on public.deliveries;
create trigger trg_deliveries_driver_same_company
  before insert or update of driver_id, company_id on public.deliveries
  for each row
  execute function public.enforce_delivery_driver_same_company();

commit;
