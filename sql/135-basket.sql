-- =========================================================================
-- 135: the basket. Several items, from the gym and from sellers, ordered
-- together and paid with one M-Pesa payment.
--
-- place_shop_basket makes one order per item (each checked exactly like a
-- single order by place_shop_order: options, stock, how it can reach the
-- buyer, the Shop terms) under one checkout. The buyer picks, per seller
-- (and for the gym's own items), collection or delivery, and pays one
-- delivery fee per seller: a seller's highest fee among their items, and
-- one gym delivery-area fee. submit_checkout_claim sends one M-Pesa code
-- for the whole checkout; confirming it (review_mpesa_claim) marks every
-- unpaid item in it paid. Items can still be cancelled or refunded one by
-- one (sql/134). Run after 134.
-- =========================================================================

create table if not exists public.checkouts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.checkouts enable row level security;
drop policy if exists "read own checkouts" on public.checkouts;
create policy "read own checkouts" on public.checkouts for select to authenticated using (user_id = my_user_id() or is_front_office());
grant select on public.checkouts to authenticated;

alter table public.orders add column if not exists checkout_id uuid references public.checkouts(id) on delete set null;
create index if not exists orders_checkout on public.orders(checkout_id);

alter table public.mpesa_claims add column if not exists checkout_id uuid references public.checkouts(id) on delete set null;
alter table public.mpesa_claims drop constraint if exists mpesa_claims_check;
alter table public.mpesa_claims add constraint mpesa_claims_check
  check (num_nonnulls(invoice_id, order_id, checkout_id) = 1 or status <> 'pending');

-- p_items: [{product, option, qty}]. p_choices: {"gym" | <seller id>: "pickup" | "seller" | "zone:<area id>"}.
create or replace function public.place_shop_basket(p_items jsonb, p_choices jsonb, p_address text default null, p_phone text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := my_user_id();
  v_checkout uuid;
  it jsonb;
  p public.products%rowtype;
  v_choice text;
  v_physical boolean;
  v_order uuid;
  g record;
  v_first uuid;
begin
  if me is null then raise exception 'Please sign in to order.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your basket is empty.'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'That''s a lot of items! Please order up to 30 at a time.'; end if;

  insert into public.checkouts (user_id) values (me) returning id into v_checkout;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from public.products where id = nullif(it->>'product', '')::uuid;
    if not found then raise exception 'Something in your basket is no longer available. Please remove it and try again.'; end if;
    v_choice := coalesce(p_choices->>coalesce(p.retailer_id::text, 'gym'), 'pickup');
    v_physical := p.type not in ('package', 'digital');
    v_order := place_shop_order(p.id, greatest(coalesce((it->>'qty')::integer, 1), 1),
      case when v_physical and v_choice like 'zone:%' then nullif(substr(v_choice, 6), '')::uuid end,
      p_address, p_phone, nullif(it->>'option', '')::uuid, v_physical and v_choice = 'seller');
    update public.orders set checkout_id = v_checkout where id = v_order;
  end loop;

  -- One delivery fee per delivery: it stays on one item of each seller's
  -- (or the gym's) delivered items, the highest of their fees.
  for g in
    select coalesce(retailer_id::text, 'gym') as k, max(delivery_fee) as fee
    from public.orders where checkout_id = v_checkout and fulfilment = 'delivery'
    group by 1
  loop
    select id into v_first from public.orders
    where checkout_id = v_checkout and fulfilment = 'delivery' and coalesce(retailer_id::text, 'gym') = g.k
    order by delivery_fee desc, created_at, id limit 1;
    update public.orders
    set amount = amount - delivery_fee + case when id = v_first then g.fee else 0 end,
        delivery_fee = case when id = v_first then g.fee else 0 end
    where checkout_id = v_checkout and fulfilment = 'delivery' and coalesce(retailer_id::text, 'gym') = g.k;
  end loop;
  return v_checkout;
end;
$$;

-- One M-Pesa code for everything still unpaid in a checkout.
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

-- A member's own unpaid order cancelled before paying: the rest of its
-- checkout stays. (cancel_my_order, sql/134, works per item.)

-- Confirming a payment: an invoice, one order, or every unpaid item in a checkout.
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
  elsif c.order_id is not null or c.checkout_id is not null then
    if c.order_id is not null and not exists (select 1 from orders where id = c.order_id) then raise exception 'That order no longer exists.'; end if;
    for v_order in select * from orders
                   where (id = c.order_id or (c.checkout_id is not null and checkout_id = c.checkout_id)) and status = 'pending'
                   order by created_at for update loop
      select * into v_product from products where id = v_order.product_id;
      update orders set status = 'paid' where id = v_order.id;
      if v_product.type = 'package' then
        update users set credits = coalesce(credits, 0) + coalesce(v_product.credits, 0) * v_order.quantity where id = c.user_id;
      elsif v_product.type <> 'digital' then
        perform shop_take_order_stock(v_order.id);
      end if;
    end loop;
  else
    raise exception 'That invoice or order no longer exists.';
  end if;

  update mpesa_claims set status = 'confirmed', note = left(v_note, 300), reviewed_by = my_user_id(), reviewed_at = now() where id = p_id;
  insert into notifications (user_id, type, message, link_tab)
  values (c.user_id, 'mpesa_claim', 'Your M-Pesa payment ' || c.code || ' is confirmed. Thank you!', null);
  return 'confirmed';
end;
$$;

revoke all on function public.place_shop_basket(jsonb, jsonb, text, text), public.submit_checkout_claim(uuid, integer, text) from public, anon;
grant execute on function public.place_shop_basket(jsonb, jsonb, text, text), public.submit_checkout_claim(uuid, integer, text) to authenticated;
