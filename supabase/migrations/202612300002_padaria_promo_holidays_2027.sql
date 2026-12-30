-- Centraliza o calendário de feriados e a regra promocional semanal da Padaria Conquista
-- para eliminar as 6 cópias inline existentes e preparar a virada para 2027.
-- IMPORTANTE: revisar/confirmar com o responsável da Padaria Conquista as datas de 2027
-- antes de submeter ao Gate N4 em produção.
begin;

create table if not exists public.promo_holidays (
  scope text not null default 'padaria-conquista',
  holiday_date date not null,
  label text not null,
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (scope, holiday_date)
);

alter table public.promo_holidays enable row level security;

drop policy if exists promo_holidays_read_authenticated on public.promo_holidays;
create policy promo_holidays_read_authenticated
  on public.promo_holidays
  for select
  to authenticated, service_role
  using (true);

revoke all on table public.promo_holidays from public, anon;
grant select on table public.promo_holidays to authenticated, service_role;

-- Datas 2026 (espelho exato da regra já vigente em produção)
insert into public.promo_holidays (scope, holiday_date, label, confirmed)
values
  ('padaria-conquista', date '2026-01-01', 'Confraternização Universal', true),
  ('padaria-conquista', date '2026-04-03', 'Sexta-feira Santa', true),
  ('padaria-conquista', date '2026-04-14', 'Aniversário de Caçapava', true),
  ('padaria-conquista', date '2026-04-21', 'Tiradentes', true),
  ('padaria-conquista', date '2026-05-01', 'Dia do Trabalho', true),
  ('padaria-conquista', date '2026-06-04', 'Corpus Christi', true),
  ('padaria-conquista', date '2026-06-24', 'São João', true),
  ('padaria-conquista', date '2026-07-09', 'Revolução Constitucionalista (SP)', true),
  ('padaria-conquista', date '2026-09-07', 'Independência do Brasil', true),
  ('padaria-conquista', date '2026-10-12', 'Nossa Senhora Aparecida', true),
  ('padaria-conquista', date '2026-11-02', 'Finados', true),
  ('padaria-conquista', date '2026-11-15', 'Proclamação da República', true),
  ('padaria-conquista', date '2026-11-20', 'Dia da Consciência Negra', true),
  ('padaria-conquista', date '2026-12-25', 'Natal', true),
  -- Datas 2027 (lista completa inicial — ajustar/confirmar com a Padaria antes do N4)
  ('padaria-conquista', date '2027-01-01', 'Confraternização Universal', false),
  ('padaria-conquista', date '2027-02-09', 'Carnaval (terça-feira)', false),
  ('padaria-conquista', date '2027-03-26', 'Sexta-feira Santa', false),
  ('padaria-conquista', date '2027-04-14', 'Aniversário de Caçapava', false),
  ('padaria-conquista', date '2027-04-21', 'Tiradentes', false),
  ('padaria-conquista', date '2027-05-01', 'Dia do Trabalho', false),
  ('padaria-conquista', date '2027-05-27', 'Corpus Christi', false),
  ('padaria-conquista', date '2027-06-24', 'São João', false),
  ('padaria-conquista', date '2027-07-09', 'Revolução Constitucionalista (SP)', false),
  ('padaria-conquista', date '2027-09-07', 'Independência do Brasil', false),
  ('padaria-conquista', date '2027-10-12', 'Nossa Senhora Aparecida', false),
  ('padaria-conquista', date '2027-11-02', 'Finados', false),
  ('padaria-conquista', date '2027-11-15', 'Proclamação da República', false),
  ('padaria-conquista', date '2027-11-20', 'Dia da Consciência Negra', false),
  ('padaria-conquista', date '2027-12-25', 'Natal', false)
on conflict (scope, holiday_date) do nothing;

-- Fonte única de verdade para preço efetivo (inclui promoção semanal R$ 29,90 seg–qui fora de feriados).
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
    then 2990
    else p_base_unit_cents
  end;
$function$;

revoke all on function public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamptz) from public, anon;
grant execute on function public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamptz) to authenticated, service_role;

-- Atualiza auxiliar administrativo para usar a fonte única.
create or replace function public.padaria_configure_admin_pizza(p_company uuid, p_item jsonb)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_company public.companies;
  v_product public.products;
  v_second_product public.products;
  v_configuration jsonb := p_item -> 'configuration';
  v_size text;
  v_second_size text;
  v_flavor text;
  v_second_flavor text;
  v_unit integer;
  v_second_unit integer;
  v_product_name text;
  v_saved_configuration jsonb;
begin
  if not public.is_company_member(p_company) then raise exception 'empresa inválida'; end if;
  select * into v_company from public.companies
    where id=p_company and slug='padaria-conquista' and deleted_at is null
      and public_profile ->> 'pizza_half_price_rule' = 'average'
      and public_profile ->> 'pizza_configurator_enabled' = 'true';
  if v_company.id is null then raise exception 'configurador de pizzas indisponível'; end if;
  if coalesce(jsonb_typeof(v_configuration),'') <> 'object'
     or coalesce(v_configuration ->> 'kind','') <> 'pizza'
     or coalesce(v_configuration ->> 'mode','') not in ('whole','half')
    then raise exception 'pizza inválida'; end if;

  select * into v_product from public.products
    where id=(p_item->>'product_id')::uuid and company_id=p_company
      and is_public=true and deleted_at is null and status='available'
    for update;
  if v_product.id is null or not exists (
    select 1 from public.categories c where c.id=v_product.category_id and c.company_id=p_company
       and c.status='active' and c.deleted_at is null and lower(c.name) like '%pizza%'
  ) then raise exception 'sabor indisponível'; end if;
  v_size := case
    when coalesce(v_product.sku,'') ~ '-G$' then 'Grande'
    when coalesce(v_product.sku,'') ~ '-M$' then 'Média'
    when v_product.name ~* ' - Grande$' then 'Grande'
    when v_product.name ~* ' - M[eé]dia$' then 'Média'
    else null end;
  if v_size is null or lower(v_size) <> lower(trim(coalesce(v_configuration->>'size',''))) then
    raise exception 'tamanho inválido';
  end if;
  v_flavor := regexp_replace(v_product.name, '\s+-\s+(Grande|M[eé]dia)$', '', 'i');
  v_saved_configuration := jsonb_build_object('kind','pizza','mode','whole','size',v_size,
    'first_product_id',v_product.id,'first_flavor',v_flavor);
  v_product_name := 'Pizza ' || v_size || ' — ' || v_flavor;
  v_unit := public.padaria_effective_pizza_unit_price_cents(
    v_company.slug,
    v_company.timezone,
    v_product.sku,
    coalesce(v_product.promotional_price_cents, v_product.price_cents)
  );
  if v_configuration->>'mode'='half' then
    if coalesce(v_configuration->>'second_product_id','')='' then raise exception 'escolha a segunda metade'; end if;
    select * into v_second_product from public.products
      where id=(v_configuration->>'second_product_id')::uuid and company_id=p_company
        and category_id=v_product.category_id and is_public=true and deleted_at is null and status='available'
      for update;
    if v_second_product.id is null or v_second_product.id=v_product.id then raise exception 'escolha duas metades válidas e diferentes'; end if;
    if v_product.track_stock or v_second_product.track_stock then raise exception 'meio a meio indisponível para pizzas com estoque controlado'; end if;
    v_second_size := case
      when coalesce(v_second_product.sku,'') ~ '-G$' then 'Grande'
      when coalesce(v_second_product.sku,'') ~ '-M$' then 'Média'
      when v_second_product.name ~* ' - Grande$' then 'Grande'
      when v_second_product.name ~* ' - M[eé]dia$' then 'Média'
      else null end;
    if v_second_size is null or v_second_size<>v_size then raise exception 'escolha sabores do mesmo tamanho'; end if;
    v_second_unit := public.padaria_effective_pizza_unit_price_cents(
      v_company.slug,
      v_company.timezone,
      v_second_product.sku,
      coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents)
    );
    v_unit := round((v_unit::numeric+v_second_unit::numeric)/2)::integer;
    v_second_flavor := regexp_replace(v_second_product.name, '\s+-\s+(Grande|M[eé]dia)$', '', 'i');
    v_product_name := '½ ' || v_flavor || ' + ½ ' || v_second_flavor || ' — ' || v_size;
    v_saved_configuration := v_saved_configuration || jsonb_build_object('mode','half',
      'second_product_id',v_second_product.id,'second_flavor',v_second_flavor,'price_rule','average');
  elsif coalesce(v_configuration->>'second_product_id','')<>'' then
    raise exception 'pizza inteira não pode ter uma segunda metade';
  end if;
  return jsonb_build_object('unit_price_cents',v_unit,'product_name',v_product_name,'configuration',v_saved_configuration);
end;
$function$;
revoke all on function public.padaria_configure_admin_pizza(uuid,jsonb) from public, anon;
grant execute on function public.padaria_configure_admin_pizza(uuid,jsonb) to authenticated, service_role;

-- Atualiza checkout público para usar a fonte única (preservando SECURITY DEFINER e ACLs originais).
CREATE OR REPLACE FUNCTION public.public_store_checkout(p_slug text, p_submission_id text, p_customer_name text, p_customer_phone text, p_fulfillment fulfillment_type, p_delivery_address jsonb, p_payment_method payment_method, p_coupon_code text, p_items jsonb)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_company public.companies;
  v_existing public.orders;
  v_order public.orders;
  v_order_id uuid;
  v_number bigint;
  v_item jsonb;
  v_configuration jsonb;
  v_product public.products;
  v_second_product public.products;
  v_coupon public.coupons;
  v_qty integer;
  v_unit integer;
  v_second_unit integer;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_delivery_fee integer := 0;
  v_total integer := 0;
  v_key text;
  v_accept_closed boolean := false;
  v_name text;
  v_phone text;
  v_district text;
  v_size text;
  v_second_size text;
  v_flavor text;
  v_second_flavor text;
  v_product_name text;
  v_item_configuration jsonb;
  v_is_pizza boolean;
begin
  if p_slug is null or length(trim(p_slug)) = 0 then raise exception 'PUBLIC_STORE_NOT_FOUND'; end if;
  if p_submission_id is null or length(trim(p_submission_id)) < 8 or length(p_submission_id) > 128 then raise exception 'PUBLIC_STORE_INVALID_SUBMISSION'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then raise exception 'PUBLIC_STORE_EMPTY_CART'; end if;

  select * into v_company
  from public.companies
  where slug = trim(p_slug)
    and public_store_enabled = true
    and deleted_at is null
  for update;

  if v_company.id is null then raise exception 'PUBLIC_STORE_NOT_FOUND'; end if;

  v_accept_closed := coalesce((v_company.public_profile ->> 'accept_orders_when_closed')::boolean, false);
  if not v_company.public_store_open and not v_accept_closed then raise exception 'PUBLIC_STORE_CLOSED'; end if;

  if p_fulfillment = 'delivery' and (
    p_delivery_address is null
    or coalesce(trim(p_delivery_address ->> 'street'), '') = ''
    or coalesce(trim(p_delivery_address ->> 'number'), '') = ''
    or coalesce(trim(p_delivery_address ->> 'district'), '') = ''
  ) then raise exception 'PUBLIC_STORE_ADDRESS'; end if;

  v_key := 'store:' || trim(p_submission_id);
  select * into v_existing
  from public.orders
  where company_id = v_company.id and idempotency_key = v_key;
  if v_existing.id is not null then return v_existing; end if;

  v_name := nullif(trim(coalesce(p_customer_name, '')), '');
  v_phone := nullif(trim(coalesce(p_customer_phone, '')), '');

  -- Validate and calculate authoritative subtotal.
  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(v_item ->> 'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'PUBLIC_STORE_INVALID_ITEM';
    end if;

    begin v_qty := (v_item ->> 'quantity')::integer;
    exception when others then raise exception 'PUBLIC_STORE_INVALID_ITEM'; end;
    if v_qty is null or v_qty <= 0 or v_qty > 99 then raise exception 'PUBLIC_STORE_INVALID_ITEM'; end if;

    select * into v_product
    from public.products
    where id = (v_item ->> 'product_id')::uuid
      and company_id = v_company.id
      and is_public = true
      and deleted_at is null
    for update;

    if v_product.id is null or v_product.status <> 'available' then raise exception 'PUBLIC_STORE_PRODUCT_UNAVAILABLE'; end if;
    if v_product.track_stock and v_qty > v_product.current_stock then raise exception 'PUBLIC_STORE_STOCK'; end if;

    v_unit := public.padaria_effective_pizza_unit_price_cents(
      v_company.slug,
      v_company.timezone,
      v_product.sku,
      coalesce(v_product.promotional_price_cents, v_product.price_cents)
    );

    v_configuration := case when jsonb_typeof(v_item -> 'configuration') = 'object' then v_item -> 'configuration' else '{}'::jsonb end;

    if coalesce(v_configuration ->> 'kind', '') = 'pizza' then
      if coalesce(v_configuration ->> 'mode', '') not in ('whole','half') then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

      select exists(
        select 1 from public.categories c
        where c.id = v_product.category_id
          and c.company_id = v_company.id
          and lower(c.name) like '%pizza%'
          and c.status = 'active'
          and c.deleted_at is null
      ) into v_is_pizza;
      if not v_is_pizza then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

      v_size := case
        when coalesce(v_product.sku,'') ~ '-G$' then 'Grande'
        when coalesce(v_product.sku,'') ~ '-M$' then 'Média'
        when v_product.name ~* ' - Grande$' then 'Grande'
        when v_product.name ~* ' - M[eé]dia$' then 'Média'
        else null
      end;
      if v_size is null or lower(v_size) <> lower(trim(coalesce(v_configuration ->> 'size',''))) then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

      if v_configuration ->> 'mode' = 'whole' then
        if coalesce(v_configuration ->> 'second_product_id','') <> '' then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;
      else
        if coalesce(v_configuration ->> 'second_product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;
        if (v_configuration ->> 'second_product_id')::uuid = v_product.id then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

        select * into v_second_product
        from public.products
        where id = (v_configuration ->> 'second_product_id')::uuid
          and company_id = v_company.id
          and category_id = v_product.category_id
          and is_public = true
          and deleted_at is null
        for update;

        if v_second_product.id is null or v_second_product.status <> 'available' then raise exception 'PUBLIC_STORE_PRODUCT_UNAVAILABLE'; end if;
        if v_second_product.track_stock and v_qty > v_second_product.current_stock then raise exception 'PUBLIC_STORE_STOCK'; end if;
        -- Half-flavor inventory is not supported by the existing stock movement RPCs.
        if v_company.slug = 'padaria-conquista' and v_company.public_profile ->> 'pizza_half_price_rule' = 'average'
           and (v_product.track_stock or v_second_product.track_stock) then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

        v_second_size := case
          when coalesce(v_second_product.sku,'') ~ '-G$' then 'Grande'
          when coalesce(v_second_product.sku,'') ~ '-M$' then 'Média'
          when v_second_product.name ~* ' - Grande$' then 'Grande'
          when v_second_product.name ~* ' - M[eé]dia$' then 'Média'
          else null
        end;
        if v_second_size is null or lower(v_second_size) <> lower(v_size) then raise exception 'PUBLIC_STORE_INVALID_PIZZA'; end if;

        v_second_unit := public.padaria_effective_pizza_unit_price_cents(
          v_company.slug,
          v_company.timezone,
          v_second_product.sku,
          coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents)
        );

        -- Padaria Conquista only: average both prices; other stores keep the highest.
        v_unit := case when v_company.slug = 'padaria-conquista' and v_company.public_profile ->> 'pizza_half_price_rule' = 'average' then round((v_unit::numeric + v_second_unit::numeric) / 2)::integer else greatest(v_unit, v_second_unit) end;
      end if;
    elsif v_configuration <> '{}'::jsonb then
      raise exception 'PUBLIC_STORE_INVALID_ITEM';
    end if;

    v_subtotal := v_subtotal + (v_unit * v_qty);
  end loop;

  if p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    select * into v_coupon
    from public.coupons
    where company_id = v_company.id
      and upper(code) = upper(trim(p_coupon_code))
      and status = 'active'
      and deleted_at is null
      and now() between starts_at and expires_at
    for update;

    if v_coupon.id is null
       or v_subtotal < v_coupon.minimum_order_cents
       or (v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit)
    then raise exception 'PUBLIC_STORE_COUPON'; end if;

    v_discount := least(v_subtotal, case when v_coupon.type = 'percentage' then round(v_subtotal * v_coupon.value / 100.0)::integer else v_coupon.value end);
  end if;

  if p_fulfillment = 'delivery' then
    v_district := trim(p_delivery_address ->> 'district');
    select dz.fee_cents into v_delivery_fee
    from public.delivery_zones dz
    where dz.company_id = v_company.id and dz.active = true and lower(dz.name) = lower(v_district)
    limit 1;

    if v_delivery_fee is null then
      select dz.fee_cents into v_delivery_fee
      from public.delivery_zones dz
      where dz.company_id = v_company.id and dz.active = true and dz.is_default = true
      limit 1;
    end if;

    if v_delivery_fee is null then
      begin v_delivery_fee := greatest(coalesce((v_company.public_profile ->> 'delivery_fee_cents')::integer, 0), 0);
      exception when others then v_delivery_fee := 0; end;
    end if;
  end if;

  v_total := v_subtotal - v_discount + v_delivery_fee;
  select coalesce(max(number), 0) + 1 into v_number from public.orders where company_id = v_company.id;

  insert into public.orders(company_id, number, customer_id, customer_name, customer_phone, fulfillment, delivery_address, subtotal_cents, discount_cents, delivery_fee_cents, total_cents, payment_method, payment_status, status, source, idempotency_key)
  values(v_company.id, v_number, null, coalesce(v_name, 'Consumidor não identificado'), v_phone, p_fulfillment, case when p_fulfillment = 'delivery' then p_delivery_address else null end, v_subtotal, v_discount, v_delivery_fee, v_total, p_payment_method, 'pending', 'new', 'store', v_key)
  returning id into v_order_id;

  -- Persist order items using the same authoritative calculation and a readable kitchen label.
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid and company_id = v_company.id;
    v_qty := (v_item ->> 'quantity')::integer;
    v_unit := public.padaria_effective_pizza_unit_price_cents(
      v_company.slug,
      v_company.timezone,
      v_product.sku,
      coalesce(v_product.promotional_price_cents, v_product.price_cents)
    );

    v_configuration := case when jsonb_typeof(v_item -> 'configuration') = 'object' then v_item -> 'configuration' else '{}'::jsonb end;
    v_product_name := v_product.name;
    v_item_configuration := '{}'::jsonb;

    if coalesce(v_configuration ->> 'kind', '') = 'pizza' then
      v_size := case
        when coalesce(v_product.sku,'') ~ '-G$' then 'Grande'
        when coalesce(v_product.sku,'') ~ '-M$' then 'Média'
        when v_product.name ~* ' - Grande$' then 'Grande'
        when v_product.name ~* ' - M[eé]dia$' then 'Média'
        else trim(v_configuration ->> 'size')
      end;
      v_flavor := regexp_replace(v_product.name, '\s+-\s+(Grande|M[eé]dia)$', '', 'i');

      if v_configuration ->> 'mode' = 'half' then
        select * into v_second_product from public.products where id = (v_configuration ->> 'second_product_id')::uuid and company_id = v_company.id;
        v_second_unit := public.padaria_effective_pizza_unit_price_cents(
          v_company.slug,
          v_company.timezone,
          v_second_product.sku,
          coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents)
        );
        v_unit := case when v_company.slug = 'padaria-conquista' and v_company.public_profile ->> 'pizza_half_price_rule' = 'average' then round((v_unit::numeric + v_second_unit::numeric) / 2)::integer else greatest(v_unit, v_second_unit) end;
        v_second_flavor := regexp_replace(v_second_product.name, '\s+-\s+(Grande|M[eé]dia)$', '', 'i');
        v_product_name := '½ ' || v_flavor || ' + ½ ' || v_second_flavor || ' — ' || v_size;
        v_item_configuration := jsonb_build_object(
          'kind','pizza', 'mode','half', 'size',v_size,
          'first_product_id',v_product.id, 'second_product_id',v_second_product.id,
          'first_flavor',v_flavor, 'second_flavor',v_second_flavor,
          'price_rule', case when v_company.slug = 'padaria-conquista' and v_company.public_profile ->> 'pizza_half_price_rule' = 'average' then 'average' else 'highest' end
        );
      else
        v_product_name := 'Pizza ' || v_size || ' — ' || v_flavor;
        v_item_configuration := jsonb_build_object(
          'kind','pizza', 'mode','whole', 'size',v_size,
          'first_product_id',v_product.id, 'first_flavor',v_flavor
        );
      end if;
    end if;

    insert into public.order_items(company_id, order_id, product_id, product_name, unit_price_cents, quantity, additions, note, total_cents, configuration)
    values(
      v_company.id,
      v_order_id,
      v_product.id,
      v_product_name,
      v_unit,
      v_qty,
      case when jsonb_typeof(v_item -> 'additions') = 'array' then v_item -> 'additions' else '[]'::jsonb end,
      nullif(left(trim(coalesce(v_item ->> 'note', '')), 500), ''),
      v_unit * v_qty,
      v_item_configuration
    );
  end loop;

  if v_coupon.id is not null then
    insert into public.coupon_usages(company_id, coupon_id, order_id, customer_id, discount_cents)
    values(v_company.id, v_coupon.id, v_order_id, null, v_discount);
    update public.coupons set usage_count = usage_count + 1 where id = v_coupon.id;
  end if;

  insert into public.payments(company_id, order_id, amount_cents, method, status, notes, idempotency_key)
  values(v_company.id, v_order_id, v_total, p_payment_method, 'pending', 'Checkout da loja pública', v_key || ':payment');

  select * into v_order from public.orders where id = v_order_id;
  return v_order;
end;
$function$;

commit;
