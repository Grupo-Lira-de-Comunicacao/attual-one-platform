-- Credential-free, disposable fixture. Reproduce the tenant membership and
-- owner/operations policies inspected in production, then execute as roles.
begin;
create or replace function public.is_company_member(p_company uuid) returns boolean
language sql stable as $$ select p_company::text=current_setting('a1.fixture_company',true) $$;
grant usage on schema public,auth to authenticated,service_role,anon;
grant execute on function auth.uid() to authenticated,service_role;
grant select,insert,update,delete on companies,products,categories,customers,orders,order_items to authenticated;
revoke all on function public.create_order(uuid,uuid,text,text,fulfillment_type,jsonb,integer,integer,payment_method,payment_status,jsonb,text) from public,anon;
grant execute on function public.create_order(uuid,uuid,text,text,fulfillment_type,jsonb,integer,integer,payment_method,payment_status,jsonb,text) to authenticated,service_role;
revoke all on function public.update_order(uuid,uuid,text,text,fulfillment_type,jsonb,integer,integer,payment_method,payment_status,jsonb) from public,anon;
grant execute on function public.update_order(uuid,uuid,text,text,fulfillment_type,jsonb,integer,integer,payment_method,payment_status,jsonb) to authenticated,service_role;
revoke all on function public.public_store_checkout(text,text,text,text,fulfillment_type,jsonb,payment_method,text,jsonb) from public,anon,authenticated;
grant execute on function public.public_store_checkout(text,text,text,text,fulfillment_type,jsonb,payment_method,text,jsonb) to service_role;
alter table companies enable row level security;
create policy fixture_companies on companies for all to authenticated using (public.is_company_member(id)) with check (public.is_company_member(id));
do $policies$
declare t text;
begin
  foreach t in array array['products','categories','customers','orders','order_items'] loop
    execute format('alter table %I enable row level security',t);
    execute format('create policy fixture_member on %I for all to authenticated using (public.is_company_member(company_id)) with check (public.is_company_member(company_id))',t);
  end loop;
end;
$policies$;
set local role authenticated;
select set_config('a1.fixture_company','11111111-1111-4111-8111-111111111111',true);
do $test$
declare
  company constant uuid := '11111111-1111-4111-8111-111111111111';
  other_company constant uuid := '22222222-2222-4222-8222-222222222222';
  item jsonb := '{"product_id":"11111111-1111-4111-8111-111111111101","quantity":1,"unit_price_cents":1,"configuration":{"kind":"pizza","mode":"half","size":"Grande","second_product_id":"11111111-1111-4111-8111-111111111102"}}';
  o orders;
  saved order_items;
begin
  assert (select count(*)=1 from companies), 'RLS must hide other tenant';
  o:=public.create_order(company,null,'Fixture owner',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(item),'rls-owner');
  assert o.total_cents=4501,'owner create';
  select * into saved from order_items where order_id=o.id;
  assert saved.configuration->>'second_product_id'='11111111-1111-4111-8111-111111111102','owner saved flavors';
  o:=public.update_order(o.id,null,'Fixture edit',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(item||jsonb_build_object('item_id',saved.id,'quantity',2)));
  assert o.total_cents=9002,'owner edit';
  begin
    perform public.create_order(other_company,null,'Fixture cross tenant',null,'pickup',null,0,0,'pix','pending',jsonb_build_array(item),'rls-denied');
    raise exception 'TEST_UNEXPECTED_SUCCESS';
  exception when others then
    if sqlerrm='TEST_UNEXPECTED_SUCCESS' then raise; end if;
  end;
  begin
    perform public.padaria_configure_admin_pizza(company,jsonb_set(item,'{configuration,second_product_id}','"22222222-2222-4222-8222-222222222202"'));
    raise exception 'TEST_UNEXPECTED_SUCCESS';
  exception when others then
    if sqlerrm='TEST_UNEXPECTED_SUCCESS' then raise; end if;
  end;
  assert not has_function_privilege('anon','public.padaria_configure_admin_pizza(uuid,jsonb)','EXECUTE');
  assert not has_function_privilege('authenticated','public.public_store_checkout(text,text,text,text,fulfillment_type,jsonb,payment_method,text,jsonb)','EXECUTE');
end;
$test$;
reset role;
set local role service_role;
do $test$
declare o orders;
begin
  o:=public.public_store_checkout('padaria-conquista','rls-fixture-public',null,null,'pickup',null,'pix',null,'[{"product_id":"11111111-1111-4111-8111-111111111101","quantity":1,"configuration":{"kind":"pizza","mode":"half","size":"Grande","second_product_id":"11111111-1111-4111-8111-111111111102"}}]');
  assert o.total_cents=4501,'service checkout';
end;
$test$;
reset role;
rollback;
