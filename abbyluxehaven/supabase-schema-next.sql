-- NEXT PHASE STARTER SCHEMA — review before running in Supabase.
-- Do not run this until we have configured and reviewed authentication/RLS together.
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text not null check (category in ('Wears','Sneakers','Accessories','Perfumes')),
  price_kobo bigint not null check (price_kobo >= 0),
  image_url text,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id),
  customer_name text not null,
  email text,
  phone text not null,
  delivery_address text not null,
  items jsonb not null,
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo >= 0),
  total_kobo bigint not null check (total_kobo >= 0),
  payment_provider text check (payment_provider in ('paystack','flutterwave','whatsapp')),
  payment_reference text unique,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  order_status text not null default 'pending' check (order_status in ('pending','confirmed','processing','dispatched','delivered','cancelled')),
  created_at timestamptz not null default now()
);

-- Security note:
-- Enable RLS and write/test explicit policies before connecting the client.
-- Never allow public clients to mark orders as paid or grant themselves admin access.
