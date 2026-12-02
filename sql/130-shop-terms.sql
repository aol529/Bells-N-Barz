-- =========================================================================
-- 130: two rules for the marketplace (run after 128 and 129).
--
-- 1. A retailer (or coach) can't send products for approval until it has
--    signed its retailer agreement. (Also in sql/128 now; this brings a
--    database that ran the earlier copy of 128 up to date.)
-- 2. Shop terms for buyers (shop-terms.html). Each acceptance is recorded
--    with the terms version (app_config shop_terms_version). Orders for a
--    retailer's product need the current version accepted; the gym's own
--    products don't, so older apps keep working for those.
-- 3. A retailer sees a buyer's address and phone only when the retailer
--    delivers the order itself (not when the gym delivers it).
-- =========================================================================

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

create table if not exists public.shop_terms_acceptances (
  user_id     uuid not null references public.users(id) on delete cascade,
  version     integer not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.shop_terms_acceptances enable row level security;
drop policy if exists "read own shop terms acceptance" on public.shop_terms_acceptances;
create policy "read own shop terms acceptance" on public.shop_terms_acceptances for select to authenticated
  using (user_id = my_user_id() or is_admin());
grant select on public.shop_terms_acceptances to authenticated;

insert into public.app_config (key, value) values ('shop_terms_version', '1') on conflict (key) do nothing;

create or replace function public.shop_terms_version()
returns integer
language sql
stable
security definer
set search_path = public
as $$ select coalesce((select value::integer from public.app_config where key = 'shop_terms_version'), 1); $$;

-- True when the signed-in member has accepted the current shop terms.
create or replace function public.shop_terms_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.shop_terms_acceptances where user_id = my_user_id() and version = shop_terms_version()); $$;

create or replace function public.accept_shop_terms(p_version integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := my_user_id();
begin
  if me is null then raise exception 'Please log in first.'; end if;
  if p_version is distinct from shop_terms_version() then raise exception 'The Shop terms have changed. Please reload and read them again.'; end if;
  insert into public.shop_terms_acceptances (user_id, version) values (me, p_version) on conflict do nothing;
end;
$$;

create or replace function public.orders_need_shop_terms()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.retailer_id is not null and not exists (
       select 1 from public.shop_terms_acceptances where user_id = new.user_id and version = shop_terms_version()) then
    raise exception 'Please read and accept the Shop terms first.';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_need_shop_terms on public.orders;
create trigger orders_need_shop_terms before insert on public.orders for each row execute function public.orders_need_shop_terms();

revoke all on function public.orders_need_shop_terms() from public, anon, authenticated;
revoke all on function public.accept_shop_terms(integer) from public, anon;
grant execute on function public.accept_shop_terms(integer), public.shop_terms_ok() to authenticated;
grant execute on function public.shop_terms_version() to anon, authenticated;

-- 3.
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
