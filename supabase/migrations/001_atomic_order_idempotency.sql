-- =============================================================================
-- ABBYLUXEHAVEN — MIGRATION 001: ATOMIC WHATSAPP ORDER RPC & IDEMPOTENCY
-- =============================================================================
-- Run this migration in Supabase Dashboard -> SQL Editor AFTER supabase/schema.sql.
-- Safe to execute multiple times (idempotent).
-- Do NOT execute from frontend code.
-- =============================================================================

-- 1. Harden shared functions already present in the executed base schema.
-- These CREATE OR REPLACE definitions update the existing functions without
-- changing their behaviour or any table policies.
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

-- 2. Add idempotency_key to public.orders (nullable for legacy rows, unique when set)
alter table public.orders
  add column if not exists idempotency_key text;

alter table public.orders
  drop constraint if exists chk_orders_idempotency_key_len;

alter table public.orders
  add constraint chk_orders_idempotency_key_len
  check (
    idempotency_key is null
    or length(trim(idempotency_key)) between 8 and 128
  );

create unique index if not exists idx_orders_idempotency_key_unique
  on public.orders (idempotency_key)
  where idempotency_key is not null;

-- Index supporting burst-protection checks by customer email and creation time
create index if not exists idx_orders_email_created_at
  on public.orders (lower(customer_email), created_at desc);

-- 3. Extend client-update guard trigger function to also protect idempotency_key
create or replace function public.guard_admin_order_update()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.order_ref is distinct from old.order_ref
       or new.idempotency_key is distinct from old.idempotency_key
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

-- 4. Service-role-only helper using idx_orders_email_created_at (lower(customer_email), created_at desc)
create or replace function public.count_recent_orders_by_email(
  p_email text,
  p_since timestamptz
)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select count(*)::integer
  from public.orders
  where lower(customer_email) = lower(trim(coalesce(p_email, '')))
    and created_at >= p_since;
$$;

revoke all on function public.count_recent_orders_by_email(text, timestamptz) from public, anon, authenticated;
grant execute on function public.count_recent_orders_by_email(text, timestamptz) to service_role;

-- 5. Atomic RPC to create parent order + order_items in a single transaction
--    with concurrency-safe idempotency handling.
--    DROP FUNCTION IF EXISTS ensures upgrades from earlier 11-column RETURNS TABLE
--    drafts succeed cleanly; no database views/triggers depend on this RPC, and
--    service_role grants are immediately re-applied below.
drop function if exists public.create_whatsapp_order(
  text, text, text, text, text, text, text, text, text, jsonb, integer, integer, integer
);

create or replace function public.create_whatsapp_order(
  p_order_ref text,
  p_idempotency_key text,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_delivery_address text,
  p_delivery_state text,
  p_delivery_city text,
  p_delivery_instructions text,
  p_items jsonb,
  p_subtotal integer,
  p_delivery_fee integer,
  p_total integer
)
returns table (
  id uuid,
  order_ref text,
  subtotal integer,
  delivery_fee integer,
  total integer,
  items jsonb,
  payment_method text,
  payment_status text,
  order_status text,
  customer_name text,
  customer_phone text,
  customer_email text,
  delivery_address text,
  delivery_state text,
  delivery_city text,
  delivery_instructions text,
  already_exists boolean
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders%rowtype;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_item_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item.';
  end if;

  if p_subtotal < 0 or p_delivery_fee < 0 or p_total < 0 or p_total <> (p_subtotal + p_delivery_fee) then
    raise exception 'Invalid order financial totals.';
  end if;

  -- Check existing order by idempotency key first
  if v_key is not null then
    select o.*
      into v_order
      from public.orders o
     where o.idempotency_key = v_key
     limit 1;

    if found then
      return query
      select
        v_order.id,
        v_order.order_ref,
        v_order.subtotal,
        v_order.delivery_fee,
        v_order.total,
        v_order.items,
        v_order.payment_method,
        v_order.payment_status,
        v_order.order_status,
        v_order.customer_name,
        v_order.customer_phone,
        v_order.customer_email,
        v_order.delivery_address,
        v_order.delivery_state,
        v_order.delivery_city,
        v_order.delivery_instructions,
        true;
      return;
    end if;
  end if;

  -- Insert parent order inside a subtransaction so concurrent identical
  -- idempotency keys resolve safely without failing the request.
  begin
    insert into public.orders (
      order_ref,
      idempotency_key,
      customer_name,
      customer_phone,
      customer_email,
      delivery_address,
      delivery_state,
      delivery_city,
      delivery_instructions,
      items,
      subtotal,
      delivery_fee,
      total,
      payment_method,
      payment_status,
      payment_reference,
      order_status
    )
    values (
      p_order_ref,
      v_key,
      p_customer_name,
      p_customer_phone,
      p_customer_email,
      p_delivery_address,
      p_delivery_state,
      p_delivery_city,
      coalesce(p_delivery_instructions, ''),
      p_items,
      p_subtotal,
      p_delivery_fee,
      p_total,
      'whatsapp',
      'unpaid',
      '',
      'pending'
    )
    returning * into v_order;
  exception
    when unique_violation then
      if v_key is not null then
        select o.*
          into v_order
          from public.orders o
         where o.idempotency_key = v_key
         limit 1;

        if found then
          return query
          select
            v_order.id,
            v_order.order_ref,
            v_order.subtotal,
            v_order.delivery_fee,
            v_order.total,
            v_order.items,
            v_order.payment_method,
            v_order.payment_status,
            v_order.order_status,
            v_order.customer_name,
            v_order.customer_phone,
            v_order.customer_email,
            v_order.delivery_address,
            v_order.delivery_state,
            v_order.delivery_city,
            v_order.delivery_instructions,
            true;
          return;
        end if;
      end if;
      raise;
  end;

  -- Insert all order_items snapshots in the same transaction;
  -- any failure here automatically rolls back the parent order insert above.
  insert into public.order_items (
    order_id,
    product_id,
    product_name,
    category,
    unit_price,
    quantity,
    line_total
  )
  select
    v_order.id,
    item.id,
    item.name,
    coalesce(item.category, ''),
    item.price,
    item.qty,
    item."lineTotal"
  from jsonb_to_recordset(p_items) as item(
    id text,
    name text,
    category text,
    price integer,
    qty integer,
    "lineTotal" integer
  );

  get diagnostics v_item_count = row_count;
  if v_item_count <> jsonb_array_length(p_items) then
    raise exception 'Order items count mismatch.';
  end if;

  return query
  select
    v_order.id,
    v_order.order_ref,
    v_order.subtotal,
    v_order.delivery_fee,
    v_order.total,
    v_order.items,
    v_order.payment_method,
    v_order.payment_status,
    v_order.order_status,
    v_order.customer_name,
    v_order.customer_phone,
    v_order.customer_email,
    v_order.delivery_address,
    v_order.delivery_state,
    v_order.delivery_city,
    v_order.delivery_instructions,
    false;
end;
$$;

-- Lock down RPC execution strictly to backend service_role
revoke all on function public.create_whatsapp_order(
  text, text, text, text, text, text, text, text, text, jsonb, integer, integer, integer
) from public, anon, authenticated;

grant execute on function public.create_whatsapp_order(
  text, text, text, text, text, text, text, text, text, jsonb, integer, integer, integer
) to service_role;
