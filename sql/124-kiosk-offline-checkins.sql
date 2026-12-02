-- =========================================================================
-- 124: front door check-ins typed while the kiosk was offline.
--
-- When the internet is down, kiosk.html saves each phone + PIN check-in on
-- the tablet with the day it happened, and sends them here once it's back.
-- The PIN is checked the same way as kiosk_phone_checkin() (sql/87),
-- including the 5-wrong-PINs-in-15-minutes lock.
--  - Same day: the normal door rules run (bnb_door_checkin), so overdue
--    nudges and the rest behave as if the member had just walked in.
--  - An earlier day (the tablet was offline overnight): the visit is just
--    recorded on that day. The member already came in; the rules are about
--    letting people in, not about history.
-- The result is shown to staff on the kiosk (hold the logo), not to the
-- member, who has long left.
-- =========================================================================

create or replace function kiosk_offline_checkin(p_phone text, p_pin text, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text := bnb_phone_key(p_phone);
  v_today date := gym_local_now()::date;
  v_member uuid;
  v_first text;
begin
  if not is_kiosk() then raise exception 'This account can''t run the front door kiosk.'; end if;
  if p_day is null or p_day > v_today or p_day < v_today - 7 then
    return jsonb_build_object('ok', false, 'message', 'Too old to record (over a week ago). Add the visit by hand if needed.');
  end if;
  if length(v_key) < 7 then
    return jsonb_build_object('ok', false, 'message', 'Not a valid phone number.');
  end if;
  if (select count(*) from public.kiosk_pin_failures where phone_key = v_key and at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'message', 'Too many wrong PINs for this number; not recorded.');
  end if;

  select u.id, split_part(trim(u.full_name), ' ', 1) into v_member, v_first
  from public.users u join public.checkin_pins p on p.user_id = u.id
  where bnb_phone_key(u.phone) = v_key and p.pin_hash = crypt(coalesce(p_pin, ''), p.pin_hash)
  limit 1;

  if v_member is null then
    insert into public.kiosk_pin_failures (phone_key) values (v_key);
    return jsonb_build_object('ok', false, 'message', 'Number and PIN didn''t match; not recorded.');
  end if;
  delete from public.kiosk_pin_failures where phone_key = v_key;

  if p_day = v_today then
    return bnb_door_checkin(v_member);
  end if;
  insert into public.checkins (user_id, date) values (v_member, p_day) on conflict do nothing;
  return jsonb_build_object('ok', true, 'name', v_first, 'message', 'Recorded for ' || to_char(p_day, 'FMDy DD Mon') || '.');
end;
$$;
revoke all on function kiosk_offline_checkin(text, text, date) from public, anon;
grant execute on function kiosk_offline_checkin(text, text, date) to authenticated;
