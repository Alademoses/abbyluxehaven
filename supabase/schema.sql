-- =============================================================================
-- ABBYLUXEHAVEN — SUPABASE DATABASE, RLS & STORAGE SCHEMA (HARDENED)
-- =============================================================================
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- Safe to execute multiple times (idempotent tables, migrations, triggers,
-- grants, policies, indexes, storage bucket, and category seeds).
--
-- SECURITY RULES:
-- 1. Never expose SUPABASE_SERVICE_ROLE_KEY in frontend files.
-- 2. Public administrator sign-up is disabled; seed admins manually via SQL:
--      INSERT INTO public.admin_users (user_id, email)
--      VALUES ('<AUTH_USER_UUID>', '<ADMIN_EMAIL>')
--      ON CONFLICT (user_id) DO NOTHING;
-- =============================================================================

create extension if not exists "pgcrypto";

-- Explicit schema usage grants
grant usage on schema public to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- SHARED TRIGGER FUNCTIONS
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon;

-- Defense-in-depth guard: prevents any client role (including admins) from
-- altering payment verification or financial columns on orders.
-- Only service_role (backend Netlify Functions) or postgres can change them.
create or replace function public.guard_admin_order_update()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.order_ref is distinct from old.order_ref
       or new.customer_name is distinct from old.customer_name
       or new.customer_phone is distinct from old.customer_phone
       or new.customer_email is distinct from old.customer_email
       or new.delivery_address is distinct from old.delivery_address
       or new.delivery_state is distinct from old.delivery_state
       or new.delivery_city is distinct from old.delivery_city
       or new.delivery_instructions is distinct from old.delivery_instructions
       or new.items is distinct from old.items
       or new.subtotal is distinct from old.subtotal
       or new.delivery_fee is distinct from old.delivery_fee
       or new.total is distinct from old.total
       or new.payment_method is distinct from old.payment_method
       or new.payment_status is distinct from old.payment_status
       or new.payment_reference is distinct from old.payment_reference then
      raise exception 'Client roles may only update order_status on orders.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_admin_order_update() from public, anon;

-- -----------------------------------------------------------------------------
-- 1. ADMIN USERS (Authorisation allowlist linked to Supabase Auth)
-- -----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique check (length(trim(email)) > 0),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

revoke all on table public.admin_users from public, anon, authenticated;
grant select on table public.admin_users to authenticated;
grant all on table public.admin_users to service_role;

drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Helper used across RLS policies to verify authenticated admin membership
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.admin_users
    where auth.uid() is not null
      and user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. CATEGORIES (All 8 store categories)
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  slug text not null unique check (length(trim(slug)) > 0),
  sort_order integer not null default 10 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_sort_order
  on public.categories (sort_order asc, name asc);

alter table public.categories enable row level security;

revoke all on table public.categories from public, anon, authenticated;
grant select on table public.categories to anon, authenticated;
grant insert, update, delete on table public.categories to authenticated;
grant all on table public.categories to service_role;

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
  on public.categories
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories"
  on public.categories
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Idempotent seed for all 8 required categories
insert into public.categories (name, slug, sort_order) values
  ('Clothing', 'clothing', 1),
  ('Sneakers', 'sneakers', 2),
  ('Shoes', 'shoes', 3),
  ('Bags', 'bags', 4),
  ('Jewellery', 'jewellery', 5),
  ('Watches', 'watches', 6),
  ('Sunglasses', 'sunglasses', 7),
  ('Fragrances', 'fragrances', 8)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 3. PRODUCTS
-- -----------------------------------------------------------------------------
create table if not exists public.products (
  id text primary key default ('prod-' || substr(gen_random_uuid()::text, 1, 8)),
  name text not null check (length(trim(name)) > 0),
  category text not null references public.categories(name) on update cascade on delete restrict,
  price integer not null check (price >= 0),
  colours text not null default '',
  sizes text not null default '',
  description text not null default '',
  image_url text not null default '',
  tag text not null default '',
  symbol text not null default 'AL',
  in_stock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migration compatibility for databases created from earlier schema drafts
alter table public.products add column if not exists colours text not null default '';
alter table public.products add column if not exists sizes text not null default '';
alter table public.products add column if not exists description text not null default '';
alter table public.products add column if not exists image_url text not null default '';
alter table public.products add column if not exists tag text not null default '';
alter table public.products add column if not exists symbol text not null default 'AL';
alter table public.products add column if not exists in_stock boolean not null default true;
alter table public.products add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_products_category on public.products (category);
create index if not exists idx_products_in_stock on public.products (in_stock);
create index if not exists idx_products_created_at on public.products (created_at desc);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row
  execute function public.set_updated_at();

alter table public.products enable row level security;

revoke all on table public.products from public, anon, authenticated;
grant select on table public.products to anon, authenticated;
grant insert, update, delete on table public.products to authenticated;
grant all on table public.products to service_role;

drop policy if exists "Public can read products" on public.products;
create policy "Public can read products"
  on public.products
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products"
  on public.products
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. ORDERS
-- -----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_ref text not null unique check (length(trim(order_ref)) > 0),
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text not null check (length(trim(customer_phone)) > 0),
  customer_email text not null check (length(trim(customer_email)) > 0 and position('@' in customer_email) > 1),
  delivery_address text not null check (length(trim(delivery_address)) > 0),
  delivery_state text not null check (length(trim(delivery_state)) > 0),
  delivery_city text not null check (length(trim(delivery_city)) > 0),
  delivery_instructions text not null default '',
  items jsonb not null default '[]'::jsonb,
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  total integer not null check (total >= 0 and total = subtotal + delivery_fee),
  payment_method text not null default 'whatsapp' check (payment_method in ('whatsapp', 'paystack', 'flutterwave')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'failed')),
  payment_reference text not null default '',
  order_status text not null default 'pending' check (order_status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migration compatibility for databases created from earlier schema drafts
alter table public.orders add column if not exists delivery_instructions text not null default '';
alter table public.orders add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.orders alter column items set default '[]'::jsonb;
alter table public.orders add column if not exists payment_reference text not null default '';
alter table public.orders add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_order_status on public.orders (order_status);
create index if not exists idx_orders_payment_status on public.orders (payment_status);
create index if not exists idx_orders_payment_reference
  on public.orders (payment_reference)
  where payment_reference <> '';

drop trigger if exists trg_orders_guard_admin_update on public.orders;
create trigger trg_orders_guard_admin_update
  before update on public.orders
  for each row
  execute function public.guard_admin_order_update();

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row
  execute function public.set_updated_at();

alter table public.orders enable row level security;

-- Drop any legacy public insert policy from earlier drafts
drop policy if exists "Public can insert unpaid whatsapp orders" on public.orders;

-- Explicit privileges:
-- - anon: no access at all
-- - authenticated (checked by is_admin() RLS): SELECT + UPDATE(order_status, updated_at) only
-- - service_role: full access for backend Netlify Functions (order creation & payment verification)
revoke all on table public.orders from public, anon, authenticated;
grant select on table public.orders to authenticated;
grant update (order_status, updated_at) on table public.orders to authenticated;
grant all on table public.orders to service_role;

drop policy if exists "Admins can view and update orders" on public.orders;
drop policy if exists "Admins can view orders" on public.orders;
create policy "Admins can view orders"
  on public.orders
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update order status" on public.orders;
create policy "Admins can update order status"
  on public.orders
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. ORDER ITEMS (Normalized line-item snapshots per order)
-- -----------------------------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null check (length(trim(product_name)) > 0),
  category text not null default '',
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity >= 1 and quantity <= 99),
  line_total integer not null check (line_total >= 0 and line_total = unit_price * quantity),
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_order_items_product_id on public.order_items (product_id);

alter table public.order_items enable row level security;

-- Explicit privileges:
-- - anon: no access
-- - authenticated (checked by is_admin() RLS): SELECT only
-- - service_role: full access for backend Netlify Functions
revoke all on table public.order_items from public, anon, authenticated;
grant select on table public.order_items to authenticated;
grant all on table public.order_items to service_role;

drop policy if exists "Admins can view order items" on public.order_items;
create policy "Admins can view order items"
  on public.order_items
  for select
  to authenticated
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. STORAGE BUCKET & POLICIES (product-images)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
