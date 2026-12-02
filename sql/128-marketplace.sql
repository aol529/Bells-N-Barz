-- =========================================================================
-- 128: the shop becomes a marketplace for invited retailers.
--
-- Decided 2026-12-02:
--  - Members pay the gym (Paybill / M-Pesa) for everything. Each order
--    of a retailer's product records the gym's commission; the gym pays
--    retailers what they're owed and records each payout.
--  - Retailers' new products, and changes to live ones, wait for an admin.
--    A live product stays on sale unchanged while its changes wait.
--    Stock changes need no approval.
--  - Each product: collect at the gym, the retailer delivers (their own
--    fee), or both. The gym's own products keep the delivery areas.
--  - Retailers are invited (a one-time code), sign in with their own
--    account and see only their own products, orders and money.
--  - A contract per retailer: written from a template, edited for them,
--    signed in the app (typed name + drawn signature) by both sides,
--    printable, and a scanned signed copy can be uploaded.
--
-- Retailers never write to the tables directly: everything goes through
-- the functions below, which check who's asking.
-- Amounts are in KSh (sql/127).
-- =========================================================================

-- ---------------- RETAILERS ----------------

create table if not exists public.retailers (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(trim(name)) between 2 and 80),
  contact_name     text not null default '',
  phone            text not null default '',
  email            text not null default '',
  payout_phone     text not null default '',           -- M-Pesa number payouts go to
  commission_pct   numeric(5,2) not null default 10 check (commission_pct between 0 and 100),
  payout_schedule  text not null default 'weekly' check (payout_schedule in ('weekly','fortnightly','monthly')),
  status           text not null default 'invited' check (status in ('invited','active','paused','ended')),
  notes            text not null default '',            -- admins only
  created_at       timestamptz not null default now()
);

create table if not exists public.retailer_members (
  retailer_id uuid not null references public.retailers(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (retailer_id, user_id)
);
create index if not exists retailer_members_user on public.retailer_members(user_id);

create table if not exists public.retailer_invites (
  code        text primary key,
  retailer_id uuid not null references public.retailers(id) on delete cascade,
  created_by  uuid references public.users(id),
  created_at  timestamptz not null default now(),
  used_by     uuid references public.users(id),
  used_at     timestamptz
);

create or replace function public.is_retailer_of(p_retailer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.retailer_members m join public.retailers r on r.id = m.retailer_id
                 where m.retailer_id = p_retailer and m.user_id = my_user_id() and r.status <> 'ended');
$$;

create or replace function public.my_retailers()
returns setof public.retailers
language sql
stable
security definer
set search_path = public
as $$
  select r.* from public.retailers r join public.retailer_members m on m.retailer_id = r.id
  where m.user_id = my_user_id() and r.status <> 'ended' order by r.name;
$$;

alter table public.retailers enable row level security;
alter table public.retailer_members enable row level security;
alter table public.retailer_invites enable row level security;
drop policy if exists "admins manage retailers" on public.retailers;
create policy "admins manage retailers" on public.retailers for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admins manage retailer members" on public.retailer_members;
create policy "admins manage retailer members" on public.retailer_members for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admins manage retailer invites" on public.retailer_invites;
create policy "admins manage retailer invites" on public.retailer_invites for all to authenticated using (is_admin()) with check (is_admin());
-- Retailers read their own row through my_retailers() (it hides nothing
-- they shouldn't see except notes, which it does return: keep notes for
-- things the retailer may read, or use the admin-only retailer page).

-- A one-time code an admin gives a retailer.
create or replace function public.create_retailer_invite(p_retailer uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_code text := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
begin
  if not is_admin() then raise exception 'Only an admin can invite retailers.'; end if;
  if not exists (select 1 from public.retailers where id = p_retailer) then raise exception 'That retailer was not found.'; end if;
  insert into public.retailer_invites (code, retailer_id, created_by) values (v_code, p_retailer, my_user_id());
  return v_code;
end;
$$;

-- The retailer, signed in with their own account, enters the code.
create or replace function public.accept_retailer_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := my_user_id();
  i public.retailer_invites%rowtype;
begin
  if v_me is null then raise exception 'Sign in first.'; end if;
  select * into i from public.retailer_invites where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found or i.used_at is not null or i.created_at < now() - interval '14 days' then
    raise exception 'That code isn''t valid. Ask the gym for a new one.';
  end if;
  insert into public.retailer_members (retailer_id, user_id) values (i.retailer_id, v_me) on conflict do nothing;
  update public.retailer_invites set used_by = v_me, used_at = now() where code = i.code;
  update public.retailers set status = 'active' where id = i.retailer_id and status = 'invited';
  perform set_config('bnb.system_write', 'on', true);
  update public.users set roles = array_append(coalesce(roles, '{}'), 'retailer') where id = v_me and not (coalesce(roles, '{}') @> array['retailer']);
  return i.retailer_id;
end;
$$;

-- ---------------- PRODUCTS ----------------

alter table public.products add column if not exists retailer_id uuid references public.retailers(id) on delete restrict;
alter table public.products add column if not exists status text not null default 'live';
alter table public.products drop constraint if exists products_status_check;
alter table public.products add constraint products_status_check check (status in ('draft','pending','live','rejected','hidden'));
alter table public.products add column if not exists category text not null default '';
alter table public.products add column if not exists brand text not null default '';
alter table public.products add column if not exists details text not null default '';     -- the long description
alter table public.products add column if not exists specs jsonb not null default '[]';     -- [{label, value}]
alter table public.products add column if not exists images text[] not null default '{}';   -- public URLs (product-images bucket)
alter table public.products add column if not exists fulfil_pickup boolean not null default true;
alter table public.products add column if not exists fulfil_delivery text not null default 'gym';
alter table public.products drop constraint if exists products_fulfil_delivery_check;
alter table public.products add constraint products_fulfil_delivery_check check (fulfil_delivery in ('none','gym','retailer'));
alter table public.products add column if not exists retailer_delivery_fee numeric(10,2) not null default 0;
alter table public.products add column if not exists review_note text not null default '';
alter table public.products add column if not exists updated_at timestamptz not null default now();
create index if not exists products_retailer on public.products(retailer_id);

-- Options with their own stock (and price, if different): sizes, flavours.
create table if not exists public.product_options (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  label      text not null check (length(trim(label)) between 1 and 40),
  stock      integer not null default 0 check (stock >= 0),
  price      numeric(10,2) check (price is null or price >= 0),
  sort       integer not null default 0,
  active     boolean not null default true
);
create index if not exists product_options_product on public.product_options(product_id);

-- Changes to a live product, waiting for an admin.
create table if not exists public.product_changes (
  product_id   uuid primary key references public.products(id) on delete cascade,
  data         jsonb not null,
  submitted_at timestamptz,
  updated_at   timestamptz not null default now()
);

-- Who may see a product: anyone once live; staff and its retailer always.
drop policy if exists "anyone can read active products" on public.products;
drop policy if exists "read products" on public.products;
create policy "read products" on public.products for select using (
  (active and status = 'live') or is_staff() or (retailer_id is not null and is_retailer_of(retailer_id))
);

alter table public.product_options enable row level security;
drop policy if exists "read product options" on public.product_options;
create policy "read product options" on public.product_options for select using (
  exists (select 1 from public.products p where p.id = product_id)   -- products' own policy decides
);
drop policy if exists "admins manage product options" on public.product_options;
create policy "admins manage product options" on public.product_options for all to authenticated using (is_admin()) with check (is_admin());

alter table public.product_changes enable row level security;
drop policy if exists "read product changes" on public.product_changes;
create policy "read product changes" on public.product_changes for select to authenticated using (
  is_admin() or exists (select 1 from public.products p where p.id = product_id and p.retailer_id is not null and is_retailer_of(p.retailer_id))
);

create or replace function public.bnb_notify_retailer(p_retailer uuid, p_message text, p_tab text default 'myshop')
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (user_id, type, message, link_tab)
  select m.user_id, 'retailer', left(p_message, 500), p_tab from public.retailer_members m where m.retailer_id = p_retailer;
$$;

create or replace function public.bnb_notify_admins(p_message text, p_tab text default 'shop')
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (user_id, type, message, link_tab)
  select id, 'retailer', left(p_message, 500), p_tab from public.users
  where roles && array['admin']::text[] and status <> 'suspended' and archived_at is null;
$$;

-- Writes a product's fields and options from p (shared by saving a draft
-- and approving changes). Not callable by anyone directly.
create or replace function public.bnb_write_product(p_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o jsonb;
  keep uuid[] := '{}';
  v_id uuid;
  n integer := 0;
begin
  update public.products set
    type        = case when p->>'type' in ('merch','supplement','gear','food','other') then p->>'type' else 'other' end,
    name        = left(trim(p->>'name'), 80),
    category    = left(trim(coalesce(p->>'category', '')), 40),
    brand       = left(trim(coalesce(p->>'brand', '')), 60),
    description = left(trim(coalesce(p->>'summary', '')), 200),
    details     = left(coalesce(p->>'details', ''), 6000),
    specs       = coalesce((select jsonb_agg(jsonb_build_object('label', left(trim(s->>'label'), 40), 'value', left(trim(s->>'value'), 200)))
                            from jsonb_array_elements(coalesce(p->'specs', '[]')) s
                            where length(trim(coalesce(s->>'label', ''))) > 0), '[]'),
    images      = coalesce((select array_agg(left(x, 500)) from (select jsonb_array_elements_text(coalesce(p->'images', '[]')) x limit 6) q
                            where x like (select value from public.app_config where key = 'supabase_url') || '/storage/v1/object/public/product-images/%'), '{}'),
    price       = greatest(0, round(coalesce((p->>'price')::numeric, 0))),
    stock       = greatest(0, coalesce((p->>'stock')::integer, 0)),
    fulfil_pickup = coalesce((p->>'pickup')::boolean, true),
    fulfil_delivery = case when p->>'delivery' in ('none','retailer') then p->>'delivery' else 'none' end,
    retailer_delivery_fee = greatest(0, round(coalesce((p->>'delivery_fee')::numeric, 0))),
    updated_at  = now()
  where id = p_id;

  for o in select * from jsonb_array_elements(coalesce(p->'options', '[]')) loop
    exit when n >= 30;
    continue when length(trim(coalesce(o->>'label', ''))) = 0;
    n := n + 1;
    v_id := nullif(o->>'id', '')::uuid;
    if v_id is not null and exists (select 1 from public.product_options where id = v_id and product_id = p_id) then
      update public.product_options set label = left(trim(o->>'label'), 40), stock = greatest(0, coalesce((o->>'stock')::integer, 0)),
        price = case when nullif(o->>'price', '') is null then null else greatest(0, round((o->>'price')::numeric)) end, sort = n, active = true
      where id = v_id;
    else
      insert into public.product_options (product_id, label, stock, price, sort)
      values (p_id, left(trim(o->>'label'), 40), greatest(0, coalesce((o->>'stock')::integer, 0)),
              case when nullif(o->>'price', '') is null then null else greatest(0, round((o->>'price')::numeric)) end, n)
      returning id into v_id;
    end if;
    keep := keep || v_id;
  end loop;
  -- Options left out are switched off, not deleted: past orders point at them.
  update public.product_options set active = false where product_id = p_id and not (id = any(keep));
end;
$$;
revoke all on function public.bnb_write_product(uuid, jsonb) from public, anon, authenticated;

-- A retailer saves a product. New ones start as drafts; a draft or a sent-
-- back one is changed in place; a live one keeps selling unchanged and the
-- changes wait in product_changes until submitted and approved.
create or replace function public.save_my_product(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_retailer uuid := nullif(p->>'retailer_id', '')::uuid;
  v_id uuid := nullif(p->>'id', '')::uuid;
  cur public.products%rowtype;
begin
  if v_retailer is null or not is_retailer_of(v_retailer) then raise exception 'You can only add products for your own shop.'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Give the product a name.'; end if;
  if coalesce((p->>'price')::numeric, 0) <= 0 and not exists (select 1 from jsonb_array_elements(coalesce(p->'options', '[]')) o where coalesce((o->>'price')::numeric, 0) > 0) then
    raise exception 'Set a price in shillings.';
  end if;

  if v_id is null then
    insert into public.products (type, name, price, retailer_id, status, active)
    values ('other', left(trim(p->>'name'), 80), 0, v_retailer, 'draft', true) returning id into v_id;
    perform bnb_write_product(v_id, p);
    return v_id;
  end if;

  select * into cur from public.products where id = v_id for update;
  if not found or cur.retailer_id is distinct from v_retailer then raise exception 'That product was not found.'; end if;
  if cur.status = 'live' then
    insert into public.product_changes (product_id, data, submitted_at, updated_at) values (v_id, p, null, now())
    on conflict (product_id) do update set data = excluded.data, submitted_at = null, updated_at = now();
  else
    perform bnb_write_product(v_id, p);
    if cur.status in ('pending', 'rejected') then update public.products set status = 'draft' where id = v_id; end if;
  end if;
  return v_id;
end;
$$;

-- Sends a draft (or a live product's changes) to the admins.
create or replace function public.submit_my_product(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare cur public.products%rowtype; v_shop text;
begin
  select * into cur from public.products where id = p_id;
  if not found or cur.retailer_id is null or not is_retailer_of(cur.retailer_id) then raise exception 'That product was not found.'; end if;
  select name into v_shop from public.retailers where id = cur.retailer_id;
  if (select status from public.retailers where id = cur.retailer_id) <> 'active' then raise exception 'Your shop is paused. Talk to the gym.'; end if;
  -- Nothing goes on sale until the retailer has read and signed its agreement.
  if not exists (select 1 from public.retailer_contracts
                 where retailer_id = cur.retailer_id and status in ('sent', 'signed') and retailer_signed_at is not null) then
    raise exception 'Sign your retailer agreement first (My shop > Agreement).';
  end if;
  if cur.status = 'live' then
    update public.product_changes set submitted_at = now() where product_id = p_id;
    if not found then raise exception 'There are no changes to send.'; end if;
    perform bnb_notify_admins(v_shop || ' changed "' || cur.name || '". Check it in Shop > Approvals.');
    return 'changes sent';
  end if;
  if cur.status not in ('draft', 'rejected') then raise exception 'That product is already waiting for approval.'; end if;
  if array_length(cur.images, 1) is null then raise exception 'Add at least one photo first.'; end if;
  update public.products set status = 'pending', review_note = '' where id = p_id;
  perform bnb_notify_admins(v_shop || ' sent "' || cur.name || '" for approval. Check it in Shop > Approvals.');
  return 'sent';
end;
$$;

-- Stock changes go straight through.
create or replace function public.set_my_stock(p_product uuid, p_option uuid, p_stock integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_retailer uuid;
begin
  select retailer_id into v_retailer from public.products where id = p_product;
  if v_retailer is null or not is_retailer_of(v_retailer) then raise exception 'That product was not found.'; end if;
  if p_option is null then
    update public.products set stock = greatest(0, coalesce(p_stock, 0)) where id = p_product;
  else
    update public.product_options set stock = greatest(0, coalesce(p_stock, 0)) where id = p_option and product_id = p_product;
  end if;
end;
$$;

-- A retailer takes a product off sale (or puts it back), or deletes one never sold.
create or replace function public.hide_my_product(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare cur public.products%rowtype;
begin
  select * into cur from public.products where id = p_id;
  if not found or cur.retailer_id is null or not is_retailer_of(cur.retailer_id) then raise exception 'That product was not found.'; end if;
  if p_hidden and cur.status = 'live' then update public.products set status = 'hidden' where id = p_id;
  elsif not p_hidden and cur.status = 'hidden' then update public.products set status = 'live' where id = p_id;
  end if;
end;
$$;

create or replace function public.delete_my_product(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare cur public.products%rowtype;
begin
  select * into cur from public.products where id = p_id;
  if not found or cur.retailer_id is null or not is_retailer_of(cur.retailer_id) then raise exception 'That product was not found.'; end if;
  if exists (select 1 from public.orders where product_id = p_id) then raise exception 'It has orders, so it can only be taken off sale.'; end if;
  delete from public.products where id = p_id;
end;
$$;

-- An admin approves or sends back a product, or a live product's changes.
create or replace function public.review_product(p_id uuid, p_approve boolean, p_note text default '')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare cur public.products%rowtype; ch public.product_changes%rowtype; v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  if not is_admin() then raise exception 'Only an admin can approve products.'; end if;
  select * into cur from public.products where id = p_id for update;
  if not found then raise exception 'That product was not found.'; end if;
  select * into ch from public.product_changes where product_id = p_id and submitted_at is not null;
  if found then
    if p_approve then perform bnb_write_product(p_id, ch.data); end if;
    delete from public.product_changes where product_id = p_id;
    update public.products set review_note = v_note where id = p_id;
    if cur.retailer_id is not null then
      perform bnb_notify_retailer(cur.retailer_id, case when p_approve then 'Your changes to "' || cur.name || '" are live.'
        else 'Your changes to "' || cur.name || '" weren''t approved' || coalesce(': ' || nullif(v_note, ''), '.') || ' The product is still on sale as before.' end);
    end if;
    return case when p_approve then 'changes approved' else 'changes sent back' end;
  end if;
  if cur.status <> 'pending' then raise exception 'That product isn''t waiting for approval.'; end if;
  update public.products set status = case when p_approve then 'live' else 'rejected' end, review_note = v_note, active = true where id = p_id;
  if cur.retailer_id is not null then
    perform bnb_notify_retailer(cur.retailer_id, case when p_approve then '"' || cur.name || '" is approved and on sale.'
      else '"' || cur.name || '" was sent back' || coalesce(': ' || nullif(v_note, ''), '.') || ' Change it and send it again.' end);
  end if;
  return case when p_approve then 'approved' else 'sent back' end;
end;
$$;

-- ---------------- ORDERS ----------------

alter table public.orders add column if not exists retailer_id uuid references public.retailers(id);
alter table public.orders add column if not exists option_id uuid references public.product_options(id);
alter table public.orders add column if not exists option_label text;
alter table public.orders add column if not exists unit_price numeric(10,2);
alter table public.orders add column if not exists commission numeric(10,2) not null default 0;
alter table public.orders add column if not exists progress text not null default '';   -- '', ready, sent, done
alter table public.orders add column if not exists progress_at timestamptz;
create index if not exists orders_retailer on public.orders(retailer_id);

-- Placing an order: an option (if the product has them), and for a
-- retailer's product either collection at the gym or the retailer's delivery.
drop function if exists public.place_shop_order(uuid, integer, uuid, text, text);
create or replace function public.place_shop_order(p_product uuid, p_qty integer default 1, p_zone uuid default null,
  p_address text default null, p_phone text default null, p_option uuid default null, p_retailer_delivery boolean default false)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := my_user_id();
  p public.products%rowtype;
  o public.product_options%rowtype;
  z public.delivery_zones%rowtype;
  r public.retailers%rowtype;
  physical boolean;
  qty integer := greatest(coalesce(p_qty, 1), 1);
  address text := nullif(trim(coalesce(p_address, '')), '');
  phone text := nullif(trim(coalesce(p_phone, '')), '');
  unit numeric;
  fee numeric := 0;
  how text := 'pickup';
  oid uuid;
begin
  if me is null then raise exception 'Please sign in to order.'; end if;
  select * into p from public.products where id = p_product and active and status = 'live';
  if not found then raise exception 'That product is no longer available.'; end if;
  if p.retailer_id is not null then
    select * into r from public.retailers where id = p.retailer_id;
    if r.status <> 'active' then raise exception 'That shop isn''t taking orders right now.'; end if;
  end if;

  physical := p.type not in ('package', 'digital');
  unit := p.price;
  if exists (select 1 from public.product_options where product_id = p.id and active) then
    select * into o from public.product_options where id = p_option and product_id = p.id and active;
    if not found then raise exception 'Choose an option first.'; end if;
    unit := coalesce(o.price, p.price);
    if o.stock < qty then raise exception 'Only % left in %.', o.stock, o.label; end if;
  elsif physical and coalesce(p.stock, 0) < qty then
    raise exception 'Only % left in stock.', greatest(coalesce(p.stock, 0), 0);
  end if;

  if physical and coalesce(p_retailer_delivery, false) then
    if p.retailer_id is null or p.fulfil_delivery <> 'retailer' then raise exception 'That product can''t be delivered.'; end if;
    if address is null then raise exception 'Enter your delivery address.'; end if;
    if phone is null then raise exception 'Enter a phone number for delivery.'; end if;
    fee := p.retailer_delivery_fee; how := 'delivery';
  elsif physical and p_zone is not null then
    if p.fulfil_delivery <> 'gym' then raise exception 'That product can''t be delivered by the gym.'; end if;
    select * into z from public.delivery_zones where id = p_zone and active;
    if not found then raise exception 'That delivery area is no longer available.'; end if;
    if address is null then raise exception 'Enter your delivery address.'; end if;
    if phone is null then raise exception 'Enter a phone number for delivery.'; end if;
    fee := z.fee; how := 'delivery';
  elsif physical and not p.fulfil_pickup then
    raise exception 'That product is delivery only: add your address.';
  end if;

  insert into public.orders (user_id, product_id, quantity, amount, status, fulfilment, delivery_zone, delivery_fee,
                             delivery_address, delivery_phone, retailer_id, option_id, option_label, unit_price, commission)
  values (me, p.id, qty, unit * qty + fee, 'pending', how,
          case when z.id is not null then z.name when how = 'delivery' then 'By the seller' end, fee,
          case when how = 'delivery' then address end, case when how = 'delivery' then phone end,
          p.retailer_id, o.id, o.label, unit,
          case when p.retailer_id is null then 0 else round(unit * qty * r.commission_pct / 100) end)
  returning id into oid;
  return oid;
end;
$$;
grant execute on function public.place_shop_order(uuid, integer, uuid, text, text, uuid, boolean) to authenticated;

-- Stock comes off when an order is paid, from its option if it has one.
create or replace function public.shop_take_order_stock(p_order uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype;
begin
  if not is_front_office() then raise exception 'Only the front desk can update stock'; end if;
  select * into o from public.orders where id = p_order;
  if not found then return; end if;
  if o.option_id is not null then
    update public.product_options set stock = greatest(0, stock - greatest(o.quantity, 0)) where id = o.option_id;
  else
    perform shop_take_stock(o.product_id, o.quantity);
  end if;
end;
$$;

-- Tell the retailer when one of their orders is paid.
create or replace function public.bnb_retailer_order_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.retailer_id is not null and new.status = 'paid' and old.status is distinct from 'paid' then
    perform bnb_notify_retailer(new.retailer_id, 'New paid order: ' ||
      (select name from public.products where id = new.product_id) || coalesce(' (' || new.option_label || ')', '') || ' × ' || new.quantity ||
      case when new.fulfilment = 'delivery' then ', to deliver.' else ', for collection at the gym.' end);
  end if;
  return new;
end;
$$;
drop trigger if exists orders_retailer_paid on public.orders;
create trigger orders_retailer_paid after update of status on public.orders for each row execute function public.bnb_retailer_order_paid();

-- M-Pesa approval takes stock from the right option (was shop_take_stock).
create or replace function public.review_mpesa_claim(p_id uuid, p_approve boolean, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c mpesa_claims;
  v_owed numeric;
  v_amount numeric;
  v_inv_amount numeric;
  v_order orders;
  v_product products;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not is_front_office() then raise exception 'Only the front desk can confirm payments.'; end if;
  select * into c from mpesa_claims where id = p_id for update;
  if not found then raise exception 'That payment was not found.'; end if;
  if c.status <> 'pending' then raise exception 'That payment has already been reviewed.'; end if;

  if not coalesce(p_approve, false) then
    update mpesa_claims set status = 'rejected', note = left(v_note, 300), reviewed_by = my_user_id(), reviewed_at = now() where id = p_id;
    insert into notifications (user_id, type, message, link_tab)
    values (c.user_id, 'mpesa_claim', 'We could not match M-Pesa code ' || c.code || '.'
      || coalesce(' ' || left(v_note, 300), '') || ' Please check it or talk to the front desk.', null);
    return 'rejected';
  end if;

  if c.invoice_id is not null then
    select i.amount, greatest(i.amount - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id), 0), 0)
      into v_inv_amount, v_owed
      from invoices i where i.id = c.invoice_id for update;
    if v_owed is null then raise exception 'That invoice no longer exists.'; end if;
    v_amount := least(c.amount_usd, v_owed);
    if v_amount > 0 then
      insert into payments (invoice_id, user_id, amount, date, method, notes)
      values (c.invoice_id, c.user_id, v_amount, (now() at time zone 'Africa/Nairobi')::date, 'M-Pesa',
              'M-Pesa ' || c.code || ', KSh ' || c.amount_kes);
    end if;
    if v_owed - v_amount <= 0.005 then update invoices set status = 'paid' where id = c.invoice_id; end if;
    update users u set balance = (
      select coalesce(sum(greatest(i.amount - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id), 0), 0)), 0)
      from invoices i where i.user_id = c.user_id and not coalesce(i.voided, false)
    ) where u.id = c.user_id;
  elsif c.order_id is not null then
    select * into v_order from orders where id = c.order_id for update;
    if not found then raise exception 'That order no longer exists.'; end if;
    if v_order.status = 'pending' then
      select * into v_product from products where id = v_order.product_id;
      update orders set status = 'paid' where id = v_order.id;
      if v_product.type = 'package' then
        update users set credits = coalesce(credits, 0) + coalesce(v_product.credits, 0) * v_order.quantity where id = c.user_id;
      elsif v_product.type <> 'digital' then
        perform shop_take_order_stock(v_order.id);
      end if;
    end if;
  else
    raise exception 'That invoice or order no longer exists.';
  end if;

  update mpesa_claims set status = 'confirmed', note = left(v_note, 300), reviewed_by = my_user_id(), reviewed_at = now() where id = p_id;
  insert into notifications (user_id, type, message, link_tab)
  values (c.user_id, 'mpesa_claim', 'Your M-Pesa payment ' || c.code || ' is confirmed. Thank you!', null);
  return 'confirmed';
end;
$$;

-- A retailer's orders: only what they need to fulfil them. The address and
-- phone only for orders they deliver; nothing for unpaid ones beyond the item.
create or replace function public.my_retailer_orders(p_retailer uuid)
returns table (id uuid, created_at timestamptz, product text, option_label text, quantity integer, amount numeric,
               delivery_fee numeric, commission numeric, status text, fulfilment text, member text,
               delivery_address text, delivery_phone text, progress text, progress_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (is_retailer_of(p_retailer) or is_admin()) then raise exception 'Not your shop.'; end if;
  return query
  select o.id, o.created_at, p.name, o.option_label, o.quantity, o.amount, o.delivery_fee, o.commission, o.status, o.fulfilment,
         case when o.status in ('paid','fulfilled') then split_part(trim(coalesce(u.full_name, 'Member')), ' ', 1) else 'Member' end,
         case when o.status in ('paid','fulfilled') and o.fulfilment = 'delivery' and o.delivery_zone = 'By the seller' then o.delivery_address end,
         case when o.status in ('paid','fulfilled') and o.fulfilment = 'delivery' and o.delivery_zone = 'By the seller' then o.delivery_phone end,
         o.progress, o.progress_at
  from public.orders o join public.products p on p.id = o.product_id left join public.users u on u.id = o.user_id
  where o.retailer_id = p_retailer and o.status <> 'cancelled'
  order by o.created_at desc limit 300;
end;
$$;

-- The retailer marks a paid order ready (at the gym), sent, or done.
create or replace function public.set_order_progress(p_order uuid, p_progress text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype; v_name text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.retailer_id is null or not (is_retailer_of(o.retailer_id) or is_front_office()) then raise exception 'That order was not found.'; end if;
  if o.status not in ('paid', 'fulfilled') then raise exception 'That order isn''t paid yet.'; end if;
  if p_progress not in ('ready', 'sent', 'done') then raise exception 'Unknown step.'; end if;
  update public.orders set progress = p_progress, progress_at = now(),
    status = case when p_progress = 'done' then 'fulfilled' else status end
  where id = p_order;
  select name into v_name from public.products where id = o.product_id;
  insert into public.notifications (user_id, type, message, link_tab)
  values (o.user_id, 'order', case p_progress
    when 'ready' then 'Your ' || v_name || ' is at the gym, ready to collect.'
    when 'sent' then 'Your ' || v_name || ' is on its way.'
    else 'Your ' || v_name || ' order is complete. Enjoy!' end, 'shop');
end;
$$;

-- ---------------- MONEY ----------------

create table if not exists public.retailer_payouts (
  id          uuid primary key default gen_random_uuid(),
  retailer_id uuid not null references public.retailers(id),
  amount      numeric(12,2) not null check (amount > 0),
  paid_on     date not null default (now() at time zone 'Africa/Nairobi')::date,
  mpesa_ref   text not null default '',
  note        text not null default '',
  recorded_by uuid references public.users(id),
  created_at  timestamptz not null default now()
);
alter table public.retailer_payouts enable row level security;
drop policy if exists "admins manage payouts" on public.retailer_payouts;
create policy "admins manage payouts" on public.retailer_payouts for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "retailers read their payouts" on public.retailer_payouts;
create policy "retailers read their payouts" on public.retailer_payouts for select to authenticated using (is_retailer_of(retailer_id));

-- What a retailer has earned and is owed. Paid and completed orders count;
-- the retailer's own delivery fee is theirs; the gym keeps the commission.
create or replace function public.retailer_statement(p_retailer uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v jsonb;
begin
  if not (is_retailer_of(p_retailer) or is_admin()) then raise exception 'Not your shop.'; end if;
  with s as (
    select count(*) as orders,
           coalesce(sum(amount - case when fulfilment = 'delivery' then delivery_fee else 0 end), 0) as sales,
           coalesce(sum(case when fulfilment = 'delivery' then delivery_fee else 0 end), 0) as delivery,
           coalesce(sum(commission), 0) as commission
    from public.orders where retailer_id = p_retailer and status in ('paid', 'fulfilled')
  ), p as (select coalesce(sum(amount), 0) as paid_out, max(paid_on) as last_paid from public.retailer_payouts where retailer_id = p_retailer)
  select jsonb_build_object('orders', s.orders, 'sales', s.sales, 'delivery', s.delivery, 'commission', s.commission,
                            'earned', s.sales + s.delivery - s.commission, 'paid_out', p.paid_out,
                            'owed', s.sales + s.delivery - s.commission - p.paid_out, 'last_paid', p.last_paid)
    into v from s, p;
  return v;
end;
$$;

create or replace function public.record_payout(p_retailer uuid, p_amount numeric, p_ref text, p_note text default '', p_paid_on date default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if not is_admin() then raise exception 'Only an admin can record payouts.'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount paid.'; end if;
  insert into public.retailer_payouts (retailer_id, amount, paid_on, mpesa_ref, note, recorded_by)
  values (p_retailer, round(p_amount), coalesce(p_paid_on, (now() at time zone 'Africa/Nairobi')::date),
          upper(left(trim(coalesce(p_ref, '')), 20)), left(trim(coalesce(p_note, '')), 300), my_user_id())
  returning id into v_id;
  perform bnb_notify_retailer(p_retailer, 'Payout of ' || bnb_money(p_amount) || ' sent' || coalesce(' (M-Pesa ' || nullif(upper(trim(p_ref)), '') || ')', '') || '.');
  return v_id;
end;
$$;

-- ---------------- CONTRACTS ----------------

create table if not exists public.contract_templates (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null,               -- Markdown with {{placeholders}}
  updated_at timestamptz not null default now()
);
alter table public.contract_templates enable row level security;
drop policy if exists "admins manage contract templates" on public.contract_templates;
create policy "admins manage contract templates" on public.contract_templates for all to authenticated using (is_admin()) with check (is_admin());

create table if not exists public.retailer_contracts (
  id               uuid primary key default gen_random_uuid(),
  retailer_id      uuid not null references public.retailers(id) on delete cascade,
  title            text not null,
  body             text not null,         -- this retailer's own wording
  status           text not null default 'draft' check (status in ('draft','sent','signed','void')),
  sent_at          timestamptz,
  body_sha256      text,                  -- the wording that was signed
  retailer_name    text, retailer_signature text, retailer_signed_at timestamptz, retailer_signed_by uuid references public.users(id),
  gym_name         text, gym_signature text, gym_signed_at timestamptz, gym_signed_by uuid references public.users(id),
  scan_path        text,                  -- retailer-contracts/<retailer>/<file>: the signed paper copy
  scan_uploaded_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists retailer_contracts_retailer on public.retailer_contracts(retailer_id);
alter table public.retailer_contracts enable row level security;
drop policy if exists "admins manage contracts" on public.retailer_contracts;
create policy "admins manage contracts" on public.retailer_contracts for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "retailers read their contracts" on public.retailer_contracts;
create policy "retailers read their contracts" on public.retailer_contracts for select to authenticated
  using (status <> 'draft' and is_retailer_of(retailer_id));

-- Once anyone has signed, the wording can't change (void it and write a new one).
create or replace function public.bnb_contract_guard()
returns trigger
language plpgsql
as $$
begin
  if (old.retailer_signed_at is not null or old.gym_signed_at is not null)
     and (new.body is distinct from old.body or new.title is distinct from old.title) then
    raise exception 'This contract has been signed, so its wording can''t change. Void it and write a new one.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists retailer_contracts_guard on public.retailer_contracts;
create trigger retailer_contracts_guard before update on public.retailer_contracts for each row execute function public.bnb_contract_guard();

-- Signing: the typed full name and the drawn signature (a PNG data URL).
-- The retailer signs a sent contract; an admin signs for the gym. The
-- wording's fingerprint is kept so it can be shown later what was signed.
create or replace function public.sign_contract(p_id uuid, p_name text, p_signature text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare c public.retailer_contracts%rowtype; v_hash text; v_name text := left(trim(coalesce(p_name, '')), 80);
begin
  select * into c from public.retailer_contracts where id = p_id for update;
  if not found then raise exception 'That contract was not found.'; end if;
  if c.status not in ('sent', 'signed') then raise exception 'That contract isn''t ready to sign.'; end if;
  if length(v_name) < 3 then raise exception 'Type your full name.'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,' or length(p_signature) > 400000 then raise exception 'Draw your signature first.'; end if;
  v_hash := encode(digest(c.title || E'\n' || c.body, 'sha256'), 'hex');
  if c.body_sha256 is not null and c.body_sha256 <> v_hash then raise exception 'The wording changed after it was signed.'; end if;

  if is_retailer_of(c.retailer_id) and c.retailer_signed_at is null then
    update public.retailer_contracts set retailer_name = v_name, retailer_signature = p_signature, retailer_signed_at = now(),
      retailer_signed_by = my_user_id(), body_sha256 = v_hash where id = p_id;
    perform bnb_notify_admins((select name from public.retailers where id = c.retailer_id) || ' signed "' || c.title || '". Sign it for the gym in Shop > Retailers.');
  elsif is_admin() and c.gym_signed_at is null then
    update public.retailer_contracts set gym_name = v_name, gym_signature = p_signature, gym_signed_at = now(),
      gym_signed_by = my_user_id(), body_sha256 = v_hash where id = p_id;
  else
    raise exception 'You''ve already signed this, or it isn''t yours to sign.';
  end if;
  update public.retailer_contracts set status = 'signed' where id = p_id and retailer_signed_at is not null and gym_signed_at is not null;
  if (select status from public.retailer_contracts where id = p_id) = 'signed' then
    perform bnb_notify_retailer(c.retailer_id, '"' || c.title || '" is signed by both sides. You can print or download it in My shop.');
    return 'signed by both';
  end if;
  return 'signed';
end;
$$;

-- A scan or photo of the signed paper copy, uploaded by either side.
create or replace function public.attach_contract_scan(p_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare c public.retailer_contracts%rowtype;
begin
  select * into c from public.retailer_contracts where id = p_id;
  if not found or not (is_admin() or (c.status <> 'draft' and is_retailer_of(c.retailer_id))) then raise exception 'That contract was not found.'; end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> c.retailer_id::text then raise exception 'Upload the file to this retailer''s folder.'; end if;
  update public.retailer_contracts set scan_path = p_path, scan_uploaded_at = now() where id = p_id;
end;
$$;

-- ---------------- FILES ----------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('retailer-contracts', 'retailer-contracts', false, 15728640, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

-- Product photos: <retailer id>/<file> for a retailer, gym/<file> for admins.
drop policy if exists "product images upload" on storage.objects;
create policy "product images upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'product-images' and (is_admin() or is_retailer_of(nullif((storage.foldername(name))[1], 'gym')::uuid))
);
drop policy if exists "product images delete" on storage.objects;
create policy "product images delete" on storage.objects for delete to authenticated using (
  bucket_id = 'product-images' and (is_admin() or is_retailer_of(nullif((storage.foldername(name))[1], 'gym')::uuid))
);
-- Contracts: <retailer id>/<file>; that retailer and admins only.
drop policy if exists "retailer contracts read" on storage.objects;
create policy "retailer contracts read" on storage.objects for select to authenticated using (
  bucket_id = 'retailer-contracts' and (is_admin() or is_retailer_of(((storage.foldername(name))[1])::uuid))
);
drop policy if exists "retailer contracts upload" on storage.objects;
create policy "retailer contracts upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'retailer-contracts' and (is_admin() or is_retailer_of(((storage.foldername(name))[1])::uuid))
);

-- Product photo links must point at this project's bucket (bnb_write_product).
insert into public.app_config (key, value) values ('supabase_url', 'https://orurnegmjqytuxbtoqkn.supabase.co')
on conflict (key) do nothing;

-- ---------------- GRANTS ----------------

grant select on public.product_options, public.product_changes to anon, authenticated;
grant select, insert, update, delete on public.retailers, public.retailer_members, public.retailer_invites,
  public.retailer_payouts, public.contract_templates, public.retailer_contracts to authenticated;

-- Visitors run it too: it's inside the products read rule (and says no for them).
grant execute on function public.is_retailer_of(uuid) to anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'my_retailers()', 'create_retailer_invite(uuid)', 'accept_retailer_invite(text)', 'save_my_product(jsonb)',
    'submit_my_product(uuid)', 'set_my_stock(uuid, uuid, integer)', 'hide_my_product(uuid, boolean)', 'delete_my_product(uuid)',
    'review_product(uuid, boolean, text)', 'shop_take_order_stock(uuid)', 'my_retailer_orders(uuid)', 'set_order_progress(uuid, text)',
    'retailer_statement(uuid)', 'record_payout(uuid, numeric, text, text, date)', 'sign_contract(uuid, text, text)',
    'attach_contract_scan(uuid, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.bnb_notify_retailer(uuid, text, text) from public, anon, authenticated;
revoke all on function public.bnb_notify_admins(text, text) from public, anon, authenticated;
