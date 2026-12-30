-- Padaria Conquista only. Apply atomically, after preview and isolated database regression tests.
-- Guard against accidentally activating a different tenant or price rule.
begin;
do $guard$
begin
  if exists(select 1 from public.companies where slug='padaria-conquista' and deleted_at is null
    and coalesce(public_profile->>'pizza_half_price_rule','highest') not in ('highest','average')) then
    raise exception 'unexpected Padaria Conquista half-price rule';
  end if;
end;
$guard$;

-- Canonicalize a new configured admin item; clients cannot choose its price or name.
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
    v_unit := coalesce(v_product.promotional_price_cents, v_product.price_cents);
    if v_company.slug = 'padaria-conquista' and v_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
      if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
         and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
           date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
         ) then v_unit := 2990; end if;
    end if;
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
    v_second_unit := coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents);
    if v_company.slug = 'padaria-conquista' and v_second_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
      if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
         and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
           date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
         ) then v_second_unit := 2990; end if;
    end if;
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

    v_unit := coalesce(v_product.promotional_price_cents, v_product.price_cents);
    if v_company.slug = 'padaria-conquista' and v_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
      if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
         and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
           date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
         ) then v_unit := 2990; end if;
    end if;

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

        v_second_unit := coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents);
        if v_company.slug = 'padaria-conquista' and v_second_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
          if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
             and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
               date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
             ) then v_second_unit := 2990; end if;
        end if;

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
    v_unit := coalesce(v_product.promotional_price_cents, v_product.price_cents);
    if v_company.slug = 'padaria-conquista' and v_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
      if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
         and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
           date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
         ) then v_unit := 2990; end if;
    end if;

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
        v_second_unit := coalesce(v_second_product.promotional_price_cents, v_second_product.price_cents);
        if v_company.slug = 'padaria-conquista' and v_second_product.sku = any(array['PC-PIZ-MODA-DA-CASA-G','PC-PIZ-CALABRESA-G','PC-PIZ-BAURU-G','PC-PIZ-LOMBO-G']) then
          if extract(isodow from (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo')))::int between 1 and 4
             and (now() at time zone coalesce(v_company.timezone,'America/Sao_Paulo'))::date not in (
               date '2026-01-01', date '2026-04-03', date '2026-04-14', date '2026-04-21', date '2026-05-01', date '2026-06-04', date '2026-06-24', date '2026-07-09', date '2026-09-07', date '2026-10-12', date '2026-11-02', date '2026-11-15', date '2026-11-20', date '2026-12-25'
             ) then v_second_unit := 2990; end if;
        end if;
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

CREATE OR REPLACE FUNCTION public.create_order(p_company uuid, p_customer_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment fulfillment_type, p_delivery_address jsonb, p_discount_cents integer, p_delivery_fee_cents integer, p_payment_method payment_method, p_payment_status payment_status, p_items jsonb, p_key text)
 RETURNS orders
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_existing orders; v_order orders; v_number bigint; v_order_id uuid;
  v_subtotal integer := 0; v_total integer; v_item jsonb; v_product products; v_qty integer; v_unit integer;
  v_padaria boolean := false; v_pizza jsonb; v_prepared jsonb := '[]'::jsonb;
begin
  if not is_company_member(p_company) then raise exception 'empresa inválida'; end if;

  select * into v_existing from orders where company_id=p_company and idempotency_key=p_key;
  if v_existing.id is not null then return v_existing; end if;

  if p_items is null or jsonb_array_length(p_items)=0 then raise exception 'adicione pelo menos um item'; end if;
  if p_fulfillment='delivery' and (p_delivery_address is null or coalesce(p_delivery_address->>'street','')='' or coalesce(p_delivery_address->>'number','')='') then raise exception 'informe o endereço de entrega'; end if;
  if p_customer_id is not null and not exists(select 1 from customers where id=p_customer_id and company_id=p_company) then raise exception 'cliente não encontrado'; end if;

  perform 1 from companies where id=p_company for update;
  select coalesce(max(number),0)+1 into v_number from orders where company_id=p_company;

  select exists(select 1 from public.companies where id=p_company and slug='padaria-conquista'
    and deleted_at is null) into v_padaria;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid and company_id=p_company for update;
    if v_product.id is null or v_product.status in ('inactive','out_of_stock') then raise exception '% está indisponível', coalesce(v_product.name,'produto'); end if;
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty<=0 then raise exception 'quantidade inválida'; end if;
    if v_product.track_stock and v_qty>v_product.current_stock then raise exception 'estoque insuficiente para %', v_product.name; end if;
    v_unit := (v_item->>'unit_price_cents')::integer;
    v_pizza := null;
    if v_padaria then
      if v_pizza is null and v_item->'configuration' is not null then
        v_pizza:=public.padaria_configure_admin_pizza(p_company,v_item);
      end if;
      if v_pizza is not null then v_unit:=(v_pizza->>'unit_price_cents')::integer; end if;
    end if;
    if v_unit is null or v_unit<0 then raise exception 'preço inválido'; end if;
    v_subtotal := v_subtotal + v_unit*v_qty;
    v_prepared := v_prepared || jsonb_build_array(v_item || jsonb_build_object(
      'unit_price_cents',v_unit,'product_name',coalesce(v_pizza->>'product_name',v_product.name),
      'configuration',coalesce(v_pizza->'configuration','{}'::jsonb)));

  end loop;

  v_total := v_subtotal - coalesce(p_discount_cents,0) + coalesce(p_delivery_fee_cents,0);
  if v_total<0 then raise exception 'o total do pedido não pode ser negativo'; end if;

  insert into orders(company_id,number,customer_id,customer_name,customer_phone,fulfillment,delivery_address,subtotal_cents,discount_cents,delivery_fee_cents,total_cents,payment_method,payment_status,status,source,idempotency_key,created_by)
  values(p_company,v_number,p_customer_id,coalesce(nullif(trim(p_customer_name),''),'Consumidor não identificado'),nullif(p_customer_phone,''),p_fulfillment,case when p_fulfillment='delivery' then p_delivery_address else null end,v_subtotal,coalesce(p_discount_cents,0),coalesce(p_delivery_fee_cents,0),v_total,p_payment_method,coalesce(p_payment_status,'pending'),'new','admin',p_key,auth.uid())
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(v_prepared) loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;
    v_unit := (v_item->>'unit_price_cents')::integer;
    insert into order_items(company_id,order_id,product_id,product_name,unit_price_cents,quantity,additions,note,total_cents,configuration)
    values(p_company,v_order_id,v_product.id,v_item->>'product_name',v_unit,v_qty,coalesce(v_item->'additions','[]'::jsonb),nullif(v_item->>'note',''),v_unit*v_qty,v_item->'configuration');
  end loop;

  select * into v_order from orders where id=v_order_id;
  return v_order;
end $function$;

CREATE OR REPLACE FUNCTION public.update_order(p_order uuid, p_customer_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment fulfillment_type, p_delivery_address jsonb, p_discount_cents integer, p_delivery_fee_cents integer, p_payment_method payment_method, p_payment_status payment_status, p_items jsonb)
 RETURNS orders
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_order orders; v_subtotal integer := 0; v_total integer; v_item jsonb; v_product products; v_qty integer; v_unit integer;
  v_padaria boolean := false; v_pizza jsonb; v_prepared jsonb := '[]'::jsonb;
  v_existing_item public.order_items;
begin
  select * into v_order from orders where id=p_order for update;
  if v_order.id is null or not is_company_member(v_order.company_id) then raise exception 'pedido não encontrado'; end if;
  if v_order.status<>'new' then raise exception 'somente pedidos novos podem ser editados'; end if;

  if p_items is null or jsonb_array_length(p_items)=0 then raise exception 'adicione pelo menos um item'; end if;
  if p_fulfillment='delivery' and (p_delivery_address is null or coalesce(p_delivery_address->>'street','')='' or coalesce(p_delivery_address->>'number','')='') then raise exception 'informe o endereço de entrega'; end if;
  if p_customer_id is not null and not exists(select 1 from customers where id=p_customer_id and company_id=v_order.company_id) then raise exception 'cliente não encontrado'; end if;

  select exists(select 1 from public.companies where id=v_order.company_id and slug='padaria-conquista'
    and deleted_at is null) into v_padaria;
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid and company_id=v_order.company_id for update;
    if v_product.id is null or v_product.status in ('inactive','out_of_stock') then raise exception '% está indisponível', coalesce(v_product.name,'produto'); end if;
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty<=0 then raise exception 'quantidade inválida'; end if;
    if v_product.track_stock and v_qty>v_product.current_stock then raise exception 'estoque insuficiente para %', v_product.name; end if;
    v_unit := (v_item->>'unit_price_cents')::integer;
    v_pizza := null;
    if v_padaria then
    -- Preserve original price/name/configuration of an already-saved pizza during editing.
    -- Match the existing row under the locked order, never a client-provided price.
    select * into v_existing_item from public.order_items where order_id=v_order.id
      and company_id=v_order.company_id and id=nullif(v_item->>'item_id','')::uuid and product_id=v_product.id;
    if v_existing_item.id is not null and v_existing_item.configuration->>'kind'='pizza' then
      if v_item->'configuration' is not null and (
        v_existing_item.configuration->>'mode' is distinct from v_item->'configuration'->>'mode'
        or v_existing_item.configuration->>'size' is distinct from v_item->'configuration'->>'size'
        or v_existing_item.configuration->>'second_product_id' is distinct from v_item->'configuration'->>'second_product_id'
      ) then raise exception 'para alterar sabores, remova a pizza e monte outra'; end if;
      if v_existing_item.quantity <> v_qty and v_existing_item.configuration->>'mode'='half' then
        -- Revalidate availability of both halves before accepting quantity changes; keep the saved unit price.
        if not exists(select 1 from public.products p where p.company_id=v_order.company_id
          and p.id=(v_existing_item.configuration->>'second_product_id')::uuid
          and p.status='available' and p.deleted_at is null and not p.track_stock)
          or v_product.track_stock then raise exception 'segunda metade indisponível'; end if;
      end if;
      v_pizza:=jsonb_build_object('unit_price_cents',v_existing_item.unit_price_cents,
        'product_name',v_existing_item.product_name,'configuration',v_existing_item.configuration);
    end if;
      if v_pizza is null and v_item->'configuration' is not null then
        v_pizza:=public.padaria_configure_admin_pizza(v_order.company_id,v_item);
      end if;
      if v_pizza is not null then v_unit:=(v_pizza->>'unit_price_cents')::integer; end if;
    end if;
    if v_unit is null or v_unit<0 then raise exception 'preço inválido'; end if;
    v_subtotal := v_subtotal + v_unit*v_qty;
    v_prepared := v_prepared || jsonb_build_array(v_item || jsonb_build_object(
      'unit_price_cents',v_unit,'product_name',coalesce(v_pizza->>'product_name',v_product.name),
      'configuration',coalesce(v_pizza->'configuration','{}'::jsonb)));

  end loop;

  v_total := v_subtotal - coalesce(p_discount_cents,0) + coalesce(p_delivery_fee_cents,0);
  if v_total<0 then raise exception 'o total do pedido não pode ser negativo'; end if;

  delete from order_items where order_id=v_order.id;
  for v_item in select * from jsonb_array_elements(v_prepared) loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;
    v_unit := (v_item->>'unit_price_cents')::integer;
    insert into order_items(company_id,order_id,product_id,product_name,unit_price_cents,quantity,additions,note,total_cents,configuration)
    values(v_order.company_id,v_order.id,v_product.id,v_item->>'product_name',v_unit,v_qty,coalesce(v_item->'additions','[]'::jsonb),nullif(v_item->>'note',''),v_unit*v_qty,v_item->'configuration');
  end loop;

  update orders set customer_id=p_customer_id,customer_name=coalesce(nullif(trim(p_customer_name),''),'Consumidor não identificado'),customer_phone=nullif(p_customer_phone,''),fulfillment=p_fulfillment,delivery_address=case when p_fulfillment='delivery' then p_delivery_address else null end,subtotal_cents=v_subtotal,discount_cents=coalesce(p_discount_cents,0),delivery_fee_cents=coalesce(p_delivery_fee_cents,0),total_cents=v_total,payment_method=p_payment_method,payment_status=coalesce(p_payment_status,payment_status),updated_by=auth.uid() where id=v_order.id returning * into v_order;
  return v_order;
end $function$;

-- Enable both new user interfaces and the server rule for the intended tenant, no other profile keys.
update public.companies
set public_profile=jsonb_set(public_profile,'{pizza_half_price_rule}','"average"'::jsonb,true)
where slug='padaria-conquista' and deleted_at is null and public_profile->>'pizza_configurator_enabled'='true';
commit;
