-- Disposable local PostgreSQL fixture. No access to any live project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
create type fulfillment_type as enum ('pickup','delivery','dine_in');
create type payment_method as enum ('pix','cash','credit_card','debit_card');
create type payment_status as enum ('pending','paid','partial','refunded');
create table companies (id uuid primary key, slug text unique not null, public_profile jsonb default '{}', public_store_enabled boolean default true, public_store_open boolean default true, timezone text, deleted_at timestamptz);
create table categories (id uuid primary key, company_id uuid not null references companies, name text, status text default 'active', deleted_at timestamptz);
create table products (id uuid primary key, company_id uuid not null references companies, category_id uuid references categories, name text, sku text, price_cents int, promotional_price_cents int, is_public boolean default true, track_stock boolean default false, current_stock int default 0, status text default 'available', deleted_at timestamptz);
create table customers (id uuid primary key, company_id uuid references companies);
create table orders (
 id uuid primary key default gen_random_uuid(), company_id uuid references companies, number bigint,
 customer_id uuid, customer_name text, customer_phone text, fulfillment fulfillment_type,
 delivery_address jsonb, subtotal_cents int, discount_cents int, delivery_fee_cents int, total_cents int,
 payment_method payment_method, payment_status payment_status, status text, source text, idempotency_key text,
 created_by uuid, updated_by uuid, unique(company_id,number),unique(company_id,idempotency_key)
);
create table order_items (
 id uuid primary key default gen_random_uuid(), company_id uuid references companies, order_id uuid references orders,
 product_id uuid references products,product_name text,unit_price_cents int,quantity int,additions jsonb,note text,total_cents int,
 configuration jsonb not null default '{}'
);
create table coupons (id uuid primary key, company_id uuid,code text,status text,deleted_at timestamptz,starts_at timestamptz,expires_at timestamptz,minimum_order_cents int,usage_limit int,usage_count int,type text,value int);
create table coupon_usages (company_id uuid,coupon_id uuid,order_id uuid,customer_id uuid,discount_cents int);
create table delivery_zones (company_id uuid,active boolean,name text,fee_cents int,is_default boolean);
create table payments (company_id uuid,order_id uuid,amount_cents int,method payment_method,status payment_status,notes text,idempotency_key text);
-- Simulates authenticated membership of the two fixture companies.
create function public.is_company_member(p_company uuid) returns boolean language sql stable as $$ select exists(select 1 from companies where id=p_company) $$;

insert into companies(id,slug,public_profile,timezone) values
 ('11111111-1111-4111-8111-111111111111','padaria-conquista','{"pizza_configurator_enabled":true,"pizza_half_price_rule":"highest"}','America/Sao_Paulo'),
 ('22222222-2222-4222-8222-222222222222','other-store','{"pizza_configurator_enabled":true,"pizza_half_price_rule":"highest"}','America/Sao_Paulo');
insert into categories(id,company_id,name) values
 ('11111111-1111-4111-8111-111111111110','11111111-1111-4111-8111-111111111111','Pizzas'),
 ('22222222-2222-4222-8222-222222222220','22222222-2222-4222-8222-222222222222','Pizzas');
insert into products(id,company_id,category_id,name,sku,price_cents,promotional_price_cents) values
 ('11111111-1111-4111-8111-111111111101','11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111110','Calabresa - Grande','TEST1-G',4000,null),
 ('11111111-1111-4111-8111-111111111102','11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111110','Frango - Grande','TEST2-G',5500,5001),
 ('11111111-1111-4111-8111-111111111103','11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111110','Frango - Média','TEST2-M',3000,null),
 ('11111111-1111-4111-8111-111111111104','11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111110','Marguerita - Grande','TEST4-G',4500,null),
 ('22222222-2222-4222-8222-222222222201','22222222-2222-4222-8222-222222222222','22222222-2222-4222-8222-222222222220','Calabresa - Grande','TEST1-G',4000,null),
 ('22222222-2222-4222-8222-222222222202','22222222-2222-4222-8222-222222222222','22222222-2222-4222-8222-222222222220','Frango - Grande','TEST2-G',5001,null);
