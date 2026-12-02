-- =========================================================================
-- 131: the shop and sellers.
--   shop_sellers()  "Sold by": retailers are admin-only (sql/128), so the
--                   storefront reads just the id and shop name of sellers
--                   that are trading (active). A paused or ended seller's
--                   products drop out of the catalog.
--   review_product  approving a live product's changes keeps today's stock.
-- =========================================================================

create or replace function public.shop_sellers()
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.name from public.retailers r where r.status = 'active' order by r.name;
$$;

revoke all on function public.shop_sellers() from public;
grant execute on function public.shop_sellers() to anon, authenticated;

-- Approving a live product's changes keeps today's stock: stock changes go
-- straight through (set_my_stock), so the figures saved with the changes
-- may be days old by the time they're approved.
create or replace function public.bnb_keep_stock(p_id uuid, d jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_set(
           jsonb_set(d, '{stock}', to_jsonb(coalesce((select stock from public.products where id = p_id), 0))),
           '{options}',
           coalesce((select jsonb_agg(case when po.id is not null then jsonb_set(o, '{stock}', to_jsonb(po.stock)) else o end order by n)
                     from jsonb_array_elements(coalesce(d->'options', '[]')) with ordinality as x(o, n)
                     left join public.product_options po on po.product_id = p_id and po.id::text = x.o->>'id'), '[]'::jsonb));
$$;
revoke all on function public.bnb_keep_stock(uuid, jsonb) from public, anon, authenticated;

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
    if p_approve then perform bnb_write_product(p_id, bnb_keep_stock(p_id, ch.data)); end if;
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
