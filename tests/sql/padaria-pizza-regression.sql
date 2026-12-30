-- Run only after fixture and candidate migration in a disposable PostgreSQL.
begin;
do $test$
declare
  company constant uuid := '11111111-1111-4111-8111-111111111111';
  other_company constant uuid := '22222222-2222-4222-8222-222222222222';
  first_id constant uuid := '11111111-1111-4111-8111-111111111101';
  second_id constant uuid := '11111111-1111-4111-8111-111111111102';
  medium_id constant uuid := '11111111-1111-4111-8111-111111111103';
  third_id constant uuid := '11111111-1111-4111-8111-111111111104';
  other_first constant uuid := '22222222-2222-4222-8222-222222222201';
  other_second constant uuid := '22222222-2222-4222-8222-222222222202';
  item jsonb;
  other_item jsonb;
  bad jsonb;
  admin_order orders;
  store_order orders;
  saved order_items;
  whole jsonb;
  mixed jsonb;
begin
  assert (select public_profile->>'pizza_half_price_rule'='average' from companies where id=company), 'Padaria not enabled';
  assert (select public_profile->>'pizza_half_price_rule'='highest' from companies where id=other_company), 'tenant isolation';
  assert not has_function_privilege('anon','public.padaria_configure_admin_pizza(uuid,jsonb)','EXECUTE'), 'anonymous helper';
  assert has_function_privilege('authenticated','public.padaria_configure_admin_pizza(uuid,jsonb)','EXECUTE'), 'authenticated helper';
  item := jsonb_build_object('product_id',first_id,'quantity',1,'unit_price_cents',1,'configuration',
    jsonb_build_object('kind','pizza','mode','half','size','Grande','second_product_id',second_id));
  admin_order := public.create_order(company,null,'Fixture',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(item),'admin-1');
  assert admin_order.total_cents=4501, 'admin must ignore manipulated unit price and round half cent';
  select * into saved from order_items where order_id=admin_order.id;
  assert saved.unit_price_cents=4501 and saved.configuration->>'price_rule'='average', 'admin persistence';
  assert saved.product_name='½ Calabresa + ½ Frango — Grande', 'kitchen label';
  store_order := public.public_store_checkout('padaria-conquista','fixture-store-1',null,null,'pickup',null,'pix',null,jsonb_build_array(item));
  assert store_order.total_cents=4501, 'public checkout parity';
  assert (select unit_price_cents=4501 and configuration->>'second_product_id'=second_id::text from order_items where order_id=store_order.id), 'public configuration persistence';
  assert (public.public_store_checkout('padaria-conquista','fixture-store-1',null,null,'pickup',null,'pix',null,jsonb_build_array(item))).id=store_order.id, 'idempotency';
  whole := jsonb_set(item,'{configuration}',jsonb_build_object('kind','pizza','mode','whole','size','Grande'));
  assert (public.create_order(company,null,'Fixture',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(whole),'admin-whole')).total_cents=4000, 'whole price unchanged';
  mixed:=jsonb_set(item,'{configuration,second_product_id}',to_jsonb(third_id));
  assert (public.create_order(company,null,'Fixture',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(item,mixed),'admin-mixed')).total_cents=8751, 'two different combos sharing first flavor';
  -- Do not reprice an already saved pizza when it is edited later.
  update products set price_cents=9000 where id=first_id;
  admin_order := public.update_order(admin_order.id,null,'Fixture edit',null,'pickup',null,0,0,'pix','pending',
    jsonb_build_array(item||jsonb_build_object('item_id',saved.id,'quantity',2)));
  assert admin_order.total_cents=9002, 'saved price preserved on editing';
  assert (select configuration->>'second_product_id'=second_id::text from order_items where order_id=admin_order.id), 'saved configuration preserved';
  foreach bad in array array[
    jsonb_set(item,'{configuration,second_product_id}',to_jsonb(first_id)),
    jsonb_set(item,'{configuration,second_product_id}',to_jsonb(medium_id)),
    jsonb_set(item,'{configuration,second_product_id}',to_jsonb(other_second))
  ] loop
    begin
      perform public.padaria_configure_admin_pizza(company,bad);
      raise exception 'TEST_UNEXPECTED_SUCCESS';
    exception when others then
      if sqlerrm='TEST_UNEXPECTED_SUCCESS' then raise; end if;
    end;
    begin
      perform public.public_store_checkout('padaria-conquista','fixture-invalid',null,null,'pickup',null,'pix',null,jsonb_build_array(bad));
      raise exception 'TEST_UNEXPECTED_SUCCESS';
    exception when others then
      if sqlerrm='TEST_UNEXPECTED_SUCCESS' then raise; end if;
    end;
  end loop;
  update products set track_stock=true,current_stock=10 where id=second_id;
  begin
    perform public.padaria_configure_admin_pizza(company,item);
    raise exception 'TEST_UNEXPECTED_SUCCESS';
  exception when others then
    if sqlerrm='TEST_UNEXPECTED_SUCCESS' then raise; end if;
  end;
  other_item:=jsonb_build_object('product_id',other_first,'quantity',1,'unit_price_cents',4000,'configuration',
    jsonb_build_object('kind','pizza','mode','half','size','Grande','second_product_id',other_second));
  store_order:=public.public_store_checkout('other-store','fixture-other-1',null,null,'pickup',null,'pix',null,jsonb_build_array(other_item));
  assert store_order.total_cents=5001, 'other tenant highest';
  assert (select configuration->>'price_rule'='highest' from order_items where order_id=store_order.id), 'other tenant original rule';
  -- Centralized 2027 holiday calendar helper checks (when migration 202612300002 is applied).
  if to_regprocedure('public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamp with time zone)') is not null then
    assert not has_function_privilege('anon','public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamp with time zone)','EXECUTE'), 'anonymous promo helper';
    assert has_function_privilege('authenticated','public.padaria_effective_pizza_unit_price_cents(text,text,text,integer,timestamp with time zone)','EXECUTE'), 'authenticated promo helper';
    assert public.padaria_effective_pizza_unit_price_cents('padaria-conquista','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-04-13 21:00:00-03'::timestamptz)=2990, 'normal Tuesday applies promo';
    assert public.padaria_effective_pizza_unit_price_cents('padaria-conquista','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-02-09 21:00:00-03'::timestamptz)=4500, '2027-02-09 Carnaval blocks promo';
    assert public.padaria_effective_pizza_unit_price_cents('padaria-conquista','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-04-14 21:00:00-03'::timestamptz)=4500, '2027-04-14 Cacapava holiday blocks promo';
    assert public.padaria_effective_pizza_unit_price_cents('padaria-conquista','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-04-21 21:00:00-03'::timestamptz)=4500, '2027-04-21 Tiradentes blocks promo';
    assert public.padaria_effective_pizza_unit_price_cents('padaria-conquista','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-05-27 21:00:00-03'::timestamptz)=4500, '2027-05-27 Corpus Christi blocks promo';
    assert public.padaria_effective_pizza_unit_price_cents('other-store','America/Sao_Paulo','PC-PIZ-CALABRESA-G',4500,'2027-04-13 21:00:00-03'::timestamptz)=4500, 'other tenant never receives Padaria promo';
  end if;
  raise notice 'Padaria SQL regression passed';
end;
$test$;
rollback;
