-- 116: "Back on it" — reward coming back after time away.
--
-- Same check-in trigger as 40-points-system.sql (10 points a check-in, streak
-- bonuses at 7 / 30 / 90 days), plus: a check-in after 4 or more days without
-- one gives +25 "Back on it". The first check-in ever doesn't count (nothing to
-- come back from). 25 is less than the 30+ a member would have earned by
-- coming in over those days, so staying away to collect it never pays.
--
-- Safe to run again: it only replaces the function; the trigger already points at it.

create or replace function award_checkin_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_streak integer := 0;
  v_check_date date := new.date;
  v_bonus integer := 0;
  v_prev date;
begin
  insert into public.points_ledger(user_id, delta, reason) values (new.user_id, 10, 'Checked in');

  -- Consecutive days ending at (and including) the new checkin.
  loop
    exit when not exists (
      select 1 from public.checkins where user_id = new.user_id and date = v_check_date
    );
    v_streak := v_streak + 1;
    v_check_date := v_check_date - 1;
  end loop;

  v_bonus := case v_streak
    when 7 then 50
    when 30 then 200
    when 90 then 500
    else 0
  end;

  if v_bonus > 0 then
    insert into public.points_ledger(user_id, delta, reason)
    values (new.user_id, v_bonus, v_streak || '-day streak bonus');
  end if;

  -- Back after 4+ days away.
  select max(date) into v_prev from public.checkins
   where user_id = new.user_id and date < new.date;
  if v_prev is not null and new.date - v_prev >= 4 then
    insert into public.points_ledger(user_id, delta, reason)
    values (new.user_id, 25, 'Back on it: ' || (new.date - v_prev) || ' days away');
  end if;

  return new;
end;
$$;
