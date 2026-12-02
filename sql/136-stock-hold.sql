-- =========================================================================
-- 136: holding stock for unpaid orders.
--
-- Stock still only comes off when an order is paid, but an unpaid order
-- now HOLDS its items: for shop_hold_minutes after it's placed (default
-- 120), and for as long as an M-Pesa code for it is waiting to be
-- checked. Other buyers can only order what isn't held, and the shop shows
-- what's left (shop_stock_held()). Once a hold has run out, sending a code
-- for the order only works if the items are still there.
--
-- Orders still unpaid after shop_unpaid_days (default 3), with no code
-- waiting, are cancelled every 30 minutes and the buyer is told.
-- Both numbers are in app_config. Run after 135.
-- =========================================================================

insert into public.app_config (key, value) values ('shop_hold_minutes', '120'), ('shop_unpaid_days', '3')
on conflict (key) do nothing;

-- The Shop terms now say this (shop-terms.html version 2): buyers accept
-- them again before their next order from a seller (sql/130).
update public.app_config set value = '2', updated_at = now() where key = 'shop_terms_version' and value = '1';

-- Is this unpaid order still holding its stock?
create or replace function public.bnb_order_holds(o public.orders)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select o.status = 'pending' and (
    o.created_at > now() - make_interval(mins => coalesce((select value::integer from public.app_config where key = 'shop_hold_minutes'), 120))
    or exists (select 1 from public.mpesa_claims c where c.status = 'pending'
               and (c.order_id = o.id or (o.checkout_id is not null and c.checkout_id = o.checkout_id))));
$$;

-- How many of a product (or one of its options) unpaid orders are holding.
create or replace function public.bnb_held(p_product uuid, p_option uuid, p_except uuid default null)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(o.quantity), 0)::integer from public.orders o
  where o.status = 'pending' and o.product_id = p_product and o.option_id is not distinct from p_option
    and o.id is distinct from p_except and bnb_order_holds(o);
$$;
revoke all on function public.bnb_order_holds(public.orders), public.bnb_held(uuid, uuid, uuid) from public, anon, authenticated;

-- What unpaid orders are holding, for the shop to show what's left. No
-- names or orders, just numbers per product and option.
create or replace function public.shop_stock_held()
returns table (product_id uuid, option_id uuid, held integer)
language sql
stable
security definer
set search_path = public
as $$
  select o.product_id, o.option_id, sum(o.quantity)::integer
  from public.orders o
  where o.status = 'pending' and bnb_order_holds(o)
  group by o.product_id, o.option_id;
$$;
revoke all on function public.shop_stock_held() from public;
grant execute on function public.shop_stock_held() to anon, authenticated;

-- An order whose hold has run out can still be paid if the items are there.
create or replace function public.bnb_order_still_available(o public.orders)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare p public.products%rowtype; v_stock integer;
begin
  if bnb_order_holds(o) then return true; end if;
  select * into p from public.products where id = o.product_id;
  if not found then return false; end if;
  if p.type in ('package', 'digital') then return true; end if;
  if o.option_id is not null then select stock into v_stock from public.product_options where id = o.option_id;
  else v_stock := coalesce(p.stock, 0); end if;
  return coalesce(v_stock, 0) - bnb_held(o.product_id, o.option_id, o.id) >= o.quantity;
end;
$$;
revoke all on function public.bnb_order_still_available(public.orders) from public, anon, authenticated;

-- Placing an order: only stock nobody else's unpaid order is holding.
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
    -- Stock held by other people's unpaid orders isn't available (sql/136).
    if o.stock - bnb_held(p.id, o.id) < qty then
      if o.stock - bnb_held(p.id, o.id) <= 0 and o.stock > 0 then
        raise exception 'The last % are reserved for someone else''s order that''s waiting for payment. Try again later.', o.label;
      end if;
      raise exception 'Only % left in % right now.', greatest(o.stock - bnb_held(p.id, o.id), 0), o.label;
    end if;
  elsif physical and coalesce(p.stock, 0) - bnb_held(p.id, null) < qty then
    if coalesce(p.stock, 0) - bnb_held(p.id, null) <= 0 and coalesce(p.stock, 0) > 0 then
      raise exception 'The last ones are reserved for someone else''s order that''s waiting for payment. Try again later.';
    end if;
    raise exception 'Only % left in stock right now.', greatest(coalesce(p.stock, 0) - bnb_held(p.id, null), 0);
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


-- Sending an M-Pesa code: refused for an order whose items went to someone
-- else after its hold ran out (before anyone pays for nothing).
create or replace function public.submit_mpesa_claim(p_invoice uuid, p_order uuid, p_kes integer, p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_usd numeric;
  v_status text;
  v_name text;
  v_id uuid;
  v_admin record;
  v_order public.orders%rowtype;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  if (p_invoice is null) = (p_order is null) then raise exception 'Choose one invoice or order to pay.'; end if;
  if v_code !~ '^[A-Z0-9]{10}$' then raise exception 'An M-Pesa code is 10 letters and numbers, from your confirmation SMS.'; end if;
  if p_kes is null or p_kes <= 0 or p_kes > 10000000 then raise exception 'Enter the amount you paid.'; end if;
  if (select count(*) from mpesa_claims where user_id = caller and status = 'pending') >= 10 then
    raise exception 'You have several payments waiting to be checked. Please ask the front desk.';
  end if;

  if p_invoice is not null then
    select greatest(i.amount - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id), 0), 0)
      into v_usd
      from invoices i
      where i.id = p_invoice and i.user_id = caller and not coalesce(i.voided, false);
    if v_usd is null then raise exception 'That invoice was not found.'; end if;
    if v_usd <= 0.005 then raise exception 'That invoice is already paid.'; end if;
    if exists (select 1 from mpesa_claims where invoice_id = p_invoice and status = 'pending') then
      raise exception 'A payment for this invoice is already waiting to be checked.';
    end if;
  else
    select * into v_order from orders o where o.id = p_order and o.user_id = caller;
    if not found then raise exception 'That order was not found.'; end if;
    v_usd := v_order.amount; v_status := v_order.status;
    if v_status <> 'pending' then raise exception 'That order is not waiting for payment.'; end if;
    if exists (select 1 from mpesa_claims where order_id = p_order and status = 'pending') then
      raise exception 'A payment for this order is already waiting to be checked.';
    end if;
    if not bnb_order_still_available(v_order) then
      raise exception 'Sorry, this item sold out while your order was waiting for payment. If you''ve already paid, tell the front desk and you''ll be refunded.';
    end if;
  end if;

  begin
    insert into mpesa_claims (user_id, invoice_id, order_id, amount_usd, amount_kes, code)
    values (caller, p_invoice, p_order, v_usd, p_kes, v_code)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'That M-Pesa code has already been sent in.';
  end;

  select full_name into v_name from users where id = caller;
  for v_admin in select id from users where roles && array['admin']::text[] and status <> 'suspended' loop
    insert into notifications (user_id, type, message, link_tab)
    values (v_admin.id, 'mpesa_claim',
      coalesce(v_name, 'A member') || ' sent M-Pesa code ' || v_code || ' for KSh ' || to_char(p_kes, 'FM999,999,999') || '. Check it against the statement.',
      null);
  end loop;
  return v_id;
end;
$$;

create or replace function public.submit_checkout_claim(p_checkout uuid, p_kes integer, p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_total numeric;
  v_name text;
  v_id uuid;
  v_gone text;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  if not exists (select 1 from public.checkouts where id = p_checkout and user_id = caller) then raise exception 'That order was not found.'; end if;
  if v_code !~ '^[A-Z0-9]{10}$' then raise exception 'An M-Pesa code is 10 letters and numbers, from your confirmation SMS.'; end if;
  if p_kes is null or p_kes <= 0 or p_kes > 10000000 then raise exception 'Enter the amount you paid.'; end if;
  select coalesce(sum(amount), 0) into v_total from public.orders where checkout_id = p_checkout and status = 'pending';
  if v_total <= 0 then raise exception 'Nothing in that order is waiting for payment.'; end if;
  if exists (select 1 from public.mpesa_claims where checkout_id = p_checkout and status = 'pending') then
    raise exception 'A payment for this order is already waiting to be checked.';
  end if;
  select string_agg(p.name, ', ') into v_gone from public.orders o join public.products p on p.id = o.product_id
  where o.checkout_id = p_checkout and o.status = 'pending' and not bnb_order_still_available(o);
  if v_gone is not null then
    raise exception 'Sorry, % sold out while your order was waiting for payment. Cancel that item in your orders, then pay for the rest. If you''ve already paid, tell the front desk.', v_gone;
  end if;
  if (select count(*) from public.mpesa_claims where user_id = caller and status = 'pending') >= 10 then
    raise exception 'You have several payments waiting to be checked. Please ask the front desk.';
  end if;
  begin
    insert into public.mpesa_claims (user_id, checkout_id, amount_usd, amount_kes, code)
    values (caller, p_checkout, v_total, p_kes, v_code) returning id into v_id;
  exception when unique_violation then
    raise exception 'That M-Pesa code has already been sent in.';
  end;
  select full_name into v_name from public.users where id = caller;
  perform bnb_notify_admins(coalesce(v_name, 'A member') || ' sent M-Pesa code ' || v_code || ' for KSh ' || to_char(p_kes, 'FM999,999,999') ||
    ' (a shop order of several items). Check it against the statement.', null);
  return v_id;
end;
$$;

-- Orders left unpaid too long are cancelled, and the buyer told.
create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype; n integer := 0; v_days integer;
begin
  v_days := coalesce((select value::integer from public.app_config where key = 'shop_unpaid_days'), 3);
  for o in select * from public.orders x
           where x.status = 'pending' and x.created_at < now() - make_interval(days => v_days)
             and not exists (select 1 from public.mpesa_claims c where c.status = 'pending'
                             and (c.order_id = x.id or (x.checkout_id is not null and c.checkout_id = x.checkout_id)))
           for update skip locked loop
    update public.orders set status = 'cancelled', cancelled_at = now(), refund_reason = 'Not paid within ' || v_days || ' days' where id = o.id;
    insert into public.notifications (user_id, type, message, link_tab)
    values (o.user_id, 'order', 'Your unpaid order for ' || coalesce((select name from public.products where id = o.product_id), 'an item') ||
            ' was cancelled after ' || v_days || ' days without payment. You''re welcome to order again.', 'shop');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;

-- Every 30 minutes (written like sql/117, which the SQL editor runs fine).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'bnb-shop-expiry';
    perform cron.schedule('bnb-shop-expiry', '*/30 * * * *', 'select public.expire_unpaid_orders();');
  end if;
end;
$$;
