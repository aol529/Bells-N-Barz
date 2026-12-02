-- =========================================================================
-- 127: switch every amount from US dollars to Kenyan shillings, once.
--
-- RUN ONLY AFTER: the website with the new currency code is live, and the
-- Android app 7.5 (which reads app_config.currency) is on the phones.
-- Back the database up first (~/.local/bin/backup-databases).
--
-- One fixed rate, 130 KSh to the dollar (the rate on 2 Dec 2026 was
-- 130.17). Amounts become whole shillings. Everything happens in one
-- transaction with the currency setting, so nothing is ever half-switched;
-- running it twice is refused.
-- =========================================================================

begin;

do $$
begin
  if (select value from public.app_config where key = 'currency') = 'KES' then
    raise exception 'Already switched to KES.';
  end if;
end $$;

-- Lock the money tables so nothing is written in between.
lock table public.invoices, public.payments, public.orders, public.products, public.delivery_zones,
           public.users, public.mpesa_claims, public.parking_sessions, public.parking_settings in exclusive mode;

-- The members' own-row guard on users (protect_staff_only_user_columns)
-- lets system writes through.
set local bnb.system_write = 'on';

update public.invoices         set amount        = round(amount * 130);
update public.payments         set amount        = round(amount * 130);
update public.orders           set amount        = round(amount * 130),
                                   delivery_fee  = round(delivery_fee * 130);
update public.products         set price         = round(price * 130);
update public.delivery_zones   set fee           = round(fee * 130);
update public.users            set balance       = round(balance * 130) where balance is not null;
-- amount_usd held what was owed in dollars; from now on it's shillings
-- (the column keeps its name so older code doesn't break).
update public.mpesa_claims     set amount_usd    = round(amount_usd * 130);
update public.parking_sessions set fee           = round(fee * 130) where fee is not null;
update public.parking_settings set rate_per_hour = round(rate_per_hour * 130);


comment on column public.mpesa_claims.amount_usd is 'What was owed, in KSh since sql/127 (the name is from when amounts were dollars).';

-- Notifications and reminders write amounts as shillings.
create or replace function public.bnb_money(p numeric)
returns text
language sql
immutable
as $$ select 'KSh ' || to_char(round(coalesce(p, 0)), 'FM999,999,999,990'); $$;

-- The one-time registration fee: was $0.50, now KSh 50.
create or replace function public.add_registration_invoice()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if is_staff() or current_setting('bnb.system_write', true) = 'on'
     or not feature_on('registration-fee') then
    return new;
  end if;

  insert into public.invoices (user_id, amount, type, issued_date, due_date, notes)
  values (new.id, 50, 'registration', gym_local_now()::date, gym_local_now()::date + 7,
          'One-time app registration fee');
  return new;
end;
$$;

update public.app_config set value = 'KES', updated_at = now() where key = 'currency';
-- App versions before 7.5 would multiply shillings by the rate again.
update public.app_config set value = '75', updated_at = now() where key = 'min_android_version';

commit;
