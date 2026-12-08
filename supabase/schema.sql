-- =============================================================================
-- ABBYLUXEHAVEN — SUPABASE DATABASE, RLS & STORAGE SCHEMA (STAGE 3 & 4)
-- =============================================================================
-- Run this SQL in your Supabase Dashboard -> SQL Editor.
-- After running, create an Admin user in Authentication -> Users, then run:
--   INSERT INTO public.admin_users (user_id, email)
--   VALUES ('<AUTH_USER_UUID>', '<ADMIN_EMAIL>');
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Admin allowlist table
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- Signed-in users can check only their own admin row
create policy "Admins can view own admin record"
  on public.admin_users
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Helper function used across RLS policies
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

-- 2. Categories table
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 10,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create policy "Public can read categories"
  on public.categories
  for select
  to anon, authenticated
  using (true);

create policy "Admins can manage categories"
  on public.categories
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Seed the 6 required ABBYLUXEHAVEN categories
insert into public.categories (name, slug, sort_order) values
  ('Clothing', 'clothing', 1),
  ('Sneakers', 'sneakers', 2),
  ('Bags', 'bags', 3),
  ('Jewellery', 'jewellery', 4),
  ('Sunglasses', 'sunglasses', 5),
  ('Fragrances', 'fragrances', 6)
on conflict (name) do nothing;

-- 3. Products table
create table if not exists public.products (
  id text primary key default ('prod-' || substr(gen_random_uuid()::text, 1, 8)),
  name text not null,
  category text not null references public.categories(name) on update cascade on delete restrict,
  price integer not null check (price >= 0),
  description text not null default '',
  image_url text not null default '',
  tag text not null default '',
  symbol text not null default 'AL',
  in_stock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

create policy "Public can read products"
  on public.products
  for select
  to anon, authenticated
  using (true);

create policy "Admins can manage products"
  on public.products
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Orders table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_ref text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  delivery_address text not null,
  delivery_state text not null,
  delivery_city text not null,
  delivery_instructions text not null default '',
  items jsonb not null,
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  total integer not null check (total >= 0),
  payment_method text not null default 'whatsapp' check (payment_method in ('whatsapp', 'paystack', 'flutterwave')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'failed')),
  payment_reference text not null default '',
  order_status text not null default 'pending' check (order_status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;

-- Public customers can submit unpaid WhatsApp orders only.
-- Paid statuses can ONLY be set by backend Netlify Functions using the service role key after gateway verification.
create policy "Public can insert unpaid whatsapp orders"
  on public.orders
  for insert
  to anon, authenticated
  with check (
    payment_method = 'whatsapp'
    and payment_status = 'unpaid'
    and order_status = 'pending'
  );

create policy "Admins can view and update orders"
  on public.orders
  for select
  to authenticated
  using (public.is_admin());

create policy "Admins can update order status"
  on public.orders
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Storage bucket for product images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "Public can view product images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-images');

create policy "Admins can upload product images"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "Admins can update product images"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

create policy "Admins can delete product images"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

