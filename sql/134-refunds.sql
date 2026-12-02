-- =========================================================================
-- 134: cancelling and refunding shop orders.
--
--   cancel_shop_order   front desk / admin: an unpaid order is cancelled
--                       (kept on record, not deleted). Nothing to give back.
--   cancel_my_order     the buyer cancels their own unpaid order.
--   refund_shop_order   admin: a paid order is refunded in full. The gym
--                       sends the money back by M-Pesa first and records
--                       the code here. Stock can go back on sale (if the
--                       goods never left or came back), a package's
--                       session credits are taken back, and the buyer and
--                       the seller are told.
--   report_order_problem  a seller says it can't supply a paid order; the
--                       admins are told, so the buyer can be refunded.
--
-- A refunded order no longer counts in the seller's statement (sql/128
-- retailer_statement only counts paid and fulfilled orders), so if the
-- seller was already paid for it, what they're owed goes down by that
-- amount at the next payout. The gym's commission on it isn't kept either.
-- =========================================================================

alter table public.orders add column if not exists cancelled_at  timestamptz;
alter table public.orders add column if not exists refund_amount numeric(12,2);
alter table public.orders add column if not exists refund_ref    text;
alter table public.orders add column if not exists refund_reason text;
alter table public.orders add column if not exists refunded_at   timestamptz;
alter table public.orders add column if not exists refunded_by   uuid references public.users(id);
alter table public.orders add column if not exists issue         text;          -- a seller's "can't supply" note
alter table public.orders add column if not exists issue_at      timestamptz;

create or replace function public.bnb_cancel_order(o public.orders, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if o.status <> 'pending' then raise exception 'Only an unpaid order can be cancelled. A paid one is refunded instead.'; end if;
  if exists (select 1 from public.mpesa_claims where order_id = o.id and status = 'pending') then
    raise exception 'An M-Pesa payment for this order is waiting to be checked. Confirm or reject it first.';
  end if;
  update public.orders set status = 'cancelled', cancelled_at = now(), refund_reason = nullif(left(trim(coalesce(p_reason, '')), 300), '') where id = o.id;
end;
$$;
revoke all on function public.bnb_cancel_order(public.orders, text) from public, anon, authenticated;

create or replace function public.cancel_shop_order(p_order uuid, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype; v_name text;
begin
  if not is_front_office() then raise exception 'Only the front desk can cancel orders.'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'That order was not found.'; end if;
  perform bnb_cancel_order(o, p_reason);
  select name into v_name from public.products where id = o.product_id;
  insert into public.notifications (user_id, type, message, link_tab)
  values (o.user_id, 'order', 'Your unpaid order for ' || coalesce(v_name, 'an item') || ' was cancelled' ||
          coalesce(': ' || nullif(left(trim(coalesce(p_reason, '')), 300), ''), '.'), 'billing');
end;
$$;

create or replace function public.cancel_my_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order and user_id = my_user_id() for update;
  if not found then raise exception 'That order was not found.'; end if;
  perform bnb_cancel_order(o, 'Cancelled by the buyer');
end;
$$;

create or replace function public.refund_shop_order(p_order uuid, p_ref text, p_reason text, p_restock boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype; p public.products%rowtype; v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  if not is_admin() then raise exception 'Only an admin can refund an order.'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'That order was not found.'; end if;
  if o.status not in ('paid', 'fulfilled') then raise exception 'Only a paid order can be refunded.'; end if;
  if length(v_reason) < 3 then raise exception 'Say why it''s being refunded.'; end if;
  select * into p from public.products where id = o.product_id;

  update public.orders set status = 'refunded', refund_amount = o.amount, refund_ref = upper(left(trim(coalesce(p_ref, '')), 20)),
    refund_reason = v_reason, refunded_at = now(), refunded_by = my_user_id() where id = p_order;

  if coalesce(p_restock, false) and p.type not in ('package', 'digital') then
    if o.option_id is not null then
      update public.product_options set stock = stock + greatest(o.quantity, 0) where id = o.option_id;
    else
      update public.products set stock = coalesce(stock, 0) + greatest(o.quantity, 0) where id = o.product_id;
    end if;
  end if;
  -- A package's session credits come back off (never below none).
  if p.type = 'package' then
    perform set_config('bnb.system_write', 'on', true);
    update public.users set credits = greatest(0, coalesce(credits, 0) - coalesce(p.credits, 0) * o.quantity) where id = o.user_id;
  end if;

  insert into public.notifications (user_id, type, message, link_tab)
  values (o.user_id, 'order', 'Your order for ' || coalesce(p.name, 'an item') || ' was refunded: ' || bnb_money(o.amount) ||
          coalesce(' (M-Pesa ' || nullif(upper(trim(coalesce(p_ref, ''))), '') || ')', '') || '. ' || v_reason, 'billing');
  if o.retailer_id is not null then
    perform bnb_notify_retailer(o.retailer_id, 'An order for ' || coalesce(p.name, 'a product') || coalesce(' (' || o.option_label || ')', '') ||
      ' × ' || o.quantity || ' was refunded to the buyer: ' || v_reason || ' It no longer counts in your sales.');
  end if;
end;
$$;

create or replace function public.report_order_problem(p_order uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare o public.orders%rowtype; v_shop text; v_name text; v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.retailer_id is null or not is_retailer_of(o.retailer_id) then raise exception 'That order was not found.'; end if;
  if o.status not in ('paid', 'fulfilled') then raise exception 'That order isn''t paid.'; end if;
  if length(v_reason) < 3 then raise exception 'Say what the problem is.'; end if;
  update public.orders set issue = v_reason, issue_at = now() where id = p_order;
  select name into v_shop from public.retailers where id = o.retailer_id;
  select name into v_name from public.products where id = o.product_id;
  perform bnb_notify_admins(v_shop || ' can''t supply an order for ' || coalesce(v_name, 'a product') || ': ' || v_reason || ' Refund it in Shop > Orders.');
end;
$$;

-- The seller sees refunded orders (marked), and any problem they reported.
drop function if exists public.my_retailer_orders(uuid);
create or replace function public.my_retailer_orders(p_retailer uuid)
returns table (id uuid, created_at timestamptz, product text, option_label text, quantity integer, amount numeric,
               delivery_fee numeric, commission numeric, status text, fulfilment text, member text,
               delivery_address text, delivery_phone text, progress text, progress_at timestamptz, issue text)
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
         o.progress, o.progress_at, o.issue
  from public.orders o join public.products p on p.id = o.product_id left join public.users u on u.id = o.user_id
  where o.retailer_id = p_retailer and o.status <> 'cancelled'
  order by o.created_at desc limit 300;
end;
$$;

revoke all on function public.cancel_shop_order(uuid, text), public.cancel_my_order(uuid),
  public.refund_shop_order(uuid, text, text, boolean), public.report_order_problem(uuid, text), public.my_retailer_orders(uuid) from public, anon;
grant execute on function public.cancel_shop_order(uuid, text), public.cancel_my_order(uuid),
  public.refund_shop_order(uuid, text, text, boolean), public.report_order_problem(uuid, text), public.my_retailer_orders(uuid) to authenticated;
