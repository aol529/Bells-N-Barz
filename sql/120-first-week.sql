-- ============================================================
-- 120: FIRST WEEK — a short start-here list for new members
-- Run after 119-nudge-results.sql. Safe to re-run.
--
-- Home shows new members (joined in the last 30 days) four steps:
--   1. health screening done        (a screenings row)
--   2. been in: a check-in, or a class or 1-on-1 booked
--   3. a workout logged             (mls_history)
--   4. a training buddy             (in an accountability group, or invited someone)
-- my_first_week() reports them in one call; when all four are done,
-- claim_starter_bonus() gives +50 points once ("Off to a strong start").
-- The server checks every step itself, so the app can't award points
-- it hasn't earned. The app also lets them hide the card.
-- ============================================================

create or replace function my_first_week()
returns table (joined_on date, screening boolean, been_in boolean, logged boolean, buddy boolean, bonus_claimed boolean)
language sql
stable
security definer
set search_path = public
as $$
  select (u.created_at at time zone 'Africa/Nairobi')::date,
         exists (select 1 from screenings s where s.member_id = u.id),
         exists (select 1 from checkins c where c.user_id = u.id)
           or exists (select 1 from bookings b where b.user_id = u.id and b.status in ('confirmed', 'waitlisted', 'attended'))
           or exists (select 1 from pt_bookings p where p.user_id = u.id and p.status in ('confirmed', 'completed', 'attended')),
         exists (select 1 from mls_history h where h.member_id = u.id),
         exists (select 1 from accountability_group_members a where a.user_id = u.id and a.status in ('active', 'pending'))
           or exists (select 1 from accountability_group_members a where a.invited_by = u.id),
         exists (select 1 from points_ledger l where l.user_id = u.id and l.reason = 'Off to a strong start')
  from users u
  where u.id = my_user_id();
$$;
revoke all on function my_first_week() from public, anon;
grant execute on function my_first_week() to authenticated;

create or replace function claim_starter_bonus()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  w record;
  caller uuid := my_user_id();
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  select * into w from my_first_week();
  if not found or not (w.screening and w.been_in and w.logged and w.buddy) or w.bonus_claimed then return 0; end if;
  -- One at a time per member, so two taps can't both pay.
  perform pg_advisory_xact_lock(hashtext('starter:' || caller::text));
  if exists (select 1 from points_ledger l where l.user_id = caller and l.reason = 'Off to a strong start') then return 0; end if;
  insert into points_ledger (user_id, delta, reason) values (caller, 50, 'Off to a strong start');
  return 50;
end;
$$;
revoke all on function claim_starter_bonus() from public, anon;
grant execute on function claim_starter_bonus() to authenticated;

-- ============================================================
-- Check (as a member):  select * from my_first_week();
-- Undo:  drop function if exists claim_starter_bonus(), my_first_week();
-- ============================================================
