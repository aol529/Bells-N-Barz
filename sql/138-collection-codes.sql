-- =========================================================================
-- 138: collection codes. When an order to be collected at the gym is
-- paid, it gets a 6-digit code (one per basket: every collected item in
-- it shares the code). The buyer shows the code, or its QR code
-- (BNB-COLLECT:<code>), at the desk; staff look it up and hand the items
-- over, which marks them collected and tells the buyer and any seller.
-- =========================================================================

alter table public.orders add column if not exists collect_code text;
alter table public.orders add column if not exists collected_at timestamptz;
alter table public.orders add column if not exists collected_by uuid references public.users(id);
create index if not exists orders_collect_code on public.orders(collect_code) where collected_at is null;

-- A 6-digit code no uncollected order is using.
create or replace function public.bnb_new_collect_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v text;
begin
  loop
    v := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.orders where collect_code = v and collected_at is null);
  end loop;
  return v;
end;
$$;
revoke all on function public.bnb_new_collect_code() from public, anon, authenticated;

create or replace function public.orders_collect_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('paid', 'fulfilled') and new.fulfilment = 'pickup' and new.collect_code is null and new.collected_at is null
     and (select type from public.products where id = new.product_id) not in ('package', 'digital') then
    new.collect_code := coalesce(
      (select o.collect_code from public.orders o
       where new.checkout_id is not null and o.checkout_id = new.checkout_id and o.id <> new.id
         and o.collect_code is not null and o.collected_at is null limit 1),
      bnb_new_collect_code());
  end if;
  return new;
end;
$$;
drop trigger if exists orders_collect_code on public.orders;
create trigger orders_collect_code before insert or update of status on public.orders for each row execute function public.orders_collect_code();

-- Paid orders waiting to be collected get their code now.
update public.orders set status = status
where status in ('paid', 'fulfilled') and fulfilment = 'pickup' and collect_code is null and collected_at is null;

-- What a code is for (front desk). Accepts the code typed, or scanned as BNB-COLLECT:<code>.
create or replace function public.find_collection(p_code text)
returns table (id uuid, buyer text, product text, option_label text, quantity integer, seller text, ready boolean, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare v text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
begin
  if not is_front_office() then raise exception 'Only the front desk can hand over orders.'; end if;
  if length(v) <> 6 then raise exception 'A collection code is 6 digits.'; end if;
  return query
  select o.id, coalesce(u.full_name, 'Member'), p.name, o.option_label, o.quantity,
         coalesce(r.name, 'the gym'),
         -- A seller's item is here once they've marked it ready (sql/128).
         o.retailer_id is null or o.progress in ('ready', 'done'),
         o.status
  from public.orders o
  join public.products p on p.id = o.product_id
  left join public.users u on u.id = o.user_id
  left join public.retailers r on r.id = o.retailer_id
  where o.collect_code = v and o.collected_at is null and o.status in ('paid', 'fulfilled')
  order by p.name;
end;
$$;

create or replace function public.hand_over_collection(p_code text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  o public.orders%rowtype;
  n integer := 0;
  v_buyer uuid;
begin
  if not is_front_office() then raise exception 'Only the front desk can hand over orders.'; end if;
  for o in select * from public.orders where collect_code = v and collected_at is null and status in ('paid', 'fulfilled') for update loop
    update public.orders set collected_at = now(), collected_by = my_user_id(), progress = 'done', progress_at = now(), status = 'fulfilled'
    where id = o.id;
    if o.retailer_id is not null then
      perform bnb_notify_retailer(o.retailer_id, (select name from public.products where id = o.product_id) ||
        coalesce(' (' || o.option_label || ')', '') || ' × ' || o.quantity || ' was collected by the buyer at the gym.');
    end if;
    v_buyer := o.user_id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Nothing is waiting to be collected with that code.'; end if;
  insert into public.notifications (user_id, type, message, link_tab)
  values (v_buyer, 'order', 'You collected your order (' || n || ' item' || case when n = 1 then '' else 's' end || '). Enjoy!', 'shop');
  return n;
end;
$$;

revoke all on function public.find_collection(text), public.hand_over_collection(text) from public, anon;
grant execute on function public.find_collection(text), public.hand_over_collection(text) to authenticated;
