-- =========================================================================
-- 133: remove the 13 demo products the shop started with (added 14 Oct
-- 2026, with prices converted from made-up dollar amounts), and the 5
-- unpaid test orders placed on two of them on 5 Nov 2026. Nothing else
-- refers to them (no payments, M-Pesa claims, invoices or files).
--
-- Only rows matching all of: the gym's own product (no seller), one of
-- these names, added on 14 Oct 2026. It refuses to run if any of their
-- orders was ever paid. Back the database up first.
-- =========================================================================

begin;

create temp table demo_products on commit drop as
select id from public.products
where retailer_id is null
  and created_at::date = date '2026-10-14'
  and name in ('10-Session Pack', '5-Session Pack', '20-Session Pack', 'Intro Session', 'Starter 3-Pack', 'Partner Pack',
               'Transformation 12-Week', 'Bell(e)s N'' Barz Tee', 'Gym Tote Bag', 'Lifting Straps',
               'Whey Isolate — Vanilla', 'Creatine Monohydrate', 'Off-Season Nutrition Guide');

do $$
begin
  if exists (select 1 from public.orders where product_id in (select id from demo_products) and status <> 'pending') then
    raise exception 'A demo product has a paid or completed order. Nothing was removed.';
  end if;
  if exists (select 1 from public.mpesa_claims where order_id in (select id from public.orders where product_id in (select id from demo_products))) then
    raise exception 'A demo product''s order has an M-Pesa claim. Nothing was removed.';
  end if;
end $$;

delete from public.orders where product_id in (select id from demo_products) and status = 'pending';
delete from public.products where id in (select id from demo_products);

commit;
