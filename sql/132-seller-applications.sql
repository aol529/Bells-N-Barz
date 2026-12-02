-- =========================================================================
-- 132: "Apply to sell". A member (or coach) asks to sell through the
-- gym's shop from My shop; admins are notified and approve or decline it
-- in Admin > Shop > Sellers. Approving creates the seller with the
-- applicant already signed in to it (no invite code needed); they then
-- sign the agreement the gym sends and add products for approval, as
-- with an invited seller (sql/128). One open application per person.
-- =========================================================================

create table if not exists public.seller_applications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users(id) on delete cascade,
  shop_name    text not null check (length(trim(shop_name)) between 2 and 80),
  sells        text not null default '',   -- what they'd sell
  phone        text not null default '',
  email        text not null default '',
  payout_phone text not null default '',   -- M-Pesa number for payouts
  status       text not null default 'pending' check (status in ('pending','approved','declined')),
  note         text not null default '',   -- the gym's reply when declining
  retailer_id  uuid references public.retailers(id),
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  reviewed_by  uuid references public.users(id)
);
create unique index if not exists seller_applications_one_open on public.seller_applications(user_id) where status = 'pending';
alter table public.seller_applications enable row level security;
drop policy if exists "read own or admin seller applications" on public.seller_applications;
create policy "read own or admin seller applications" on public.seller_applications for select to authenticated
  using (user_id = my_user_id() or is_admin());
grant select on public.seller_applications to authenticated;

create or replace function public.apply_to_sell(p_shop text, p_sells text, p_phone text, p_email text default '', p_payout text default '')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := my_user_id(); v_id uuid; v_name text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if length(trim(coalesce(p_shop, ''))) < 2 then raise exception 'Give your shop a name.'; end if;
  if length(trim(coalesce(p_sells, ''))) < 3 then raise exception 'Say what you''d like to sell.'; end if;
  if length(trim(coalesce(p_phone, ''))) < 9 then raise exception 'Add a phone number the gym can reach you on.'; end if;
  if exists (select 1 from public.seller_applications where user_id = me and status = 'pending') then
    raise exception 'You''ve already applied. The gym will get back to you.';
  end if;
  insert into public.seller_applications (user_id, shop_name, sells, phone, email, payout_phone)
  values (me, left(trim(p_shop), 80), left(trim(p_sells), 1000), left(trim(p_phone), 30), left(trim(coalesce(p_email, '')), 120), left(trim(coalesce(p_payout, '')), 30))
  returning id into v_id;
  select full_name into v_name from public.users where id = me;
  perform bnb_notify_admins(coalesce(v_name, 'A member') || ' applied to sell through the shop as "' || left(trim(p_shop), 80) || '". Check it in Shop > Sellers.');
  return v_id;
end;
$$;

create or replace function public.review_seller_application(p_id uuid, p_approve boolean, p_commission numeric default 10, p_note text default '')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare a public.seller_applications%rowtype; v_retailer uuid; v_contact text; v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  if not is_admin() then raise exception 'Only an admin can review applications.'; end if;
  select * into a from public.seller_applications where id = p_id for update;
  if not found then raise exception 'That application was not found.'; end if;
  if a.status <> 'pending' then raise exception 'That application has already been answered.'; end if;

  if not p_approve then
    update public.seller_applications set status = 'declined', note = v_note, reviewed_at = now(), reviewed_by = my_user_id() where id = p_id;
    insert into public.notifications (user_id, type, message, link_tab)
    values (a.user_id, 'retailer', 'Your application to sell as "' || a.shop_name || '" wasn''t approved' || coalesce(': ' || nullif(v_note, ''), '.') || ' Talk to the gym if you have questions.', 'myshop');
    return null;
  end if;

  select full_name into v_contact from public.users where id = a.user_id;
  insert into public.retailers (name, contact_name, phone, email, payout_phone, commission_pct, status, notes)
  values (a.shop_name, coalesce(v_contact, ''), a.phone, a.email, a.payout_phone,
          least(100, greatest(0, coalesce(p_commission, 10))), 'active', left('Applied to sell: ' || a.sells, 1000))
  returning id into v_retailer;
  insert into public.retailer_members (retailer_id, user_id) values (v_retailer, a.user_id) on conflict do nothing;
  perform set_config('bnb.system_write', 'on', true);
  update public.users set roles = array_append(coalesce(roles, '{}'), 'retailer')
  where id = a.user_id and not (coalesce(roles, '{}') @> array['retailer']);
  update public.seller_applications set status = 'approved', note = v_note, retailer_id = v_retailer, reviewed_at = now(), reviewed_by = my_user_id() where id = p_id;
  insert into public.notifications (user_id, type, message, link_tab)
  values (a.user_id, 'retailer', 'Your shop "' || a.shop_name || '" is approved! Open My shop: sign the agreement the gym sends you, then add your products.', 'myshop');
  return v_retailer;
end;
$$;

revoke all on function public.apply_to_sell(text, text, text, text, text) from public, anon;
revoke all on function public.review_seller_application(uuid, boolean, numeric, text) from public, anon;
grant execute on function public.apply_to_sell(text, text, text, text, text), public.review_seller_application(uuid, boolean, numeric, text) to authenticated;
