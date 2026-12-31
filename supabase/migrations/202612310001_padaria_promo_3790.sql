-- Atualiza a promoção semanal seg–qui da Padaria Conquista de R$ 29,90 (2990)
-- para R$ 37,90 (3790), alinhando checkout e painel ao cardápio ativo no Levito.
create or replace function public.padaria_effective_pizza_unit_price_cents(
  p_slug text,
  p_timezone text,
  p_sku text,
  p_base_unit_cents integer,
  p_at timestamptz default now()
)
returns integer
language sql
stable
security invoker
set search_path to 'public'
as $function$
  select case
    when p_slug = 'padaria-conquista'
      and p_sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G'])
      and extract(isodow from (p_at at time zone coalesce(p_timezone, 'America/Sao_Paulo')))::int between 1 and 4
      and not exists (
        select 1
        from public.promo_holidays h
        where h.scope = 'padaria-conquista'
          and h.holiday_date = (p_at at time zone coalesce(p_timezone, 'America/Sao_Paulo'))::date
      )
    then 3790
    else p_base_unit_cents
  end;
$function$;

revoke all on function public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamptz) from public, anon;
grant execute on function public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamptz) to authenticated, service_role;
