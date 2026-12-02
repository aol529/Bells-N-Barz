-- =========================================================================
-- 137: receipts. An order records when it was paid (paid_at), whichever
-- way it was marked paid (M-Pesa confirmed, the front desk, a basket), for
-- the buyer's receipt. Orders paid before this get the time of their
-- confirmed M-Pesa payment, or when they were placed.
-- =========================================================================

alter table public.orders add column if not exists paid_at timestamptz;

create or replace function public.orders_paid_at()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('paid', 'fulfilled') and new.paid_at is null then new.paid_at := now(); end if;
  return new;
end;
$$;
drop trigger if exists orders_paid_at on public.orders;
create trigger orders_paid_at before insert or update of status on public.orders for each row execute function public.orders_paid_at();

update public.orders o set paid_at = coalesce(
  (select max(c.reviewed_at) from public.mpesa_claims c where c.status = 'confirmed' and (c.order_id = o.id or (o.checkout_id is not null and c.checkout_id = o.checkout_id))),
  o.created_at)
where o.paid_at is null and o.status in ('paid', 'fulfilled', 'refunded');
