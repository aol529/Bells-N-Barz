-- =========================================================================
-- 125: changing door codes for the kiosk's USB QR scanner.
--
-- A member's "My Check-in Code" (app and website) becomes a QR that changes
-- every 30 seconds:  BNB-DOOR:<users.id>:<8 digits>
-- The 8 digits are made on the phone from a secret only that member and the
-- server know (like a bank's code app), so the phone needs no internet once
-- it has the secret, and a screenshot stops working after about a minute.
-- Each code works once.
--
-- The digits: step = floor(unix seconds / 30); h = HMAC-SHA256(secret,
-- step as 8 bytes big-endian); o = h[31] & 15; the 31-bit number at h[o..o+3]
-- mod 100000000, padded to 8 digits. The same in bnb_door_code() below,
-- js/bells-n-barz-checkin.js and the Android app (DoorCode.kt).
--
-- The kiosk's scanner types the QR's text and Enter; kiosk.html sends it to
-- kiosk_door_scan(). Scanned while offline, it's sent later with the time
-- it was scanned (p_at) and recorded on that day.
-- Staff scanners at the desk read the member id from either code, as before.
-- =========================================================================

create table if not exists public.door_secrets (
  user_id    uuid primary key references public.users(id) on delete cascade,
  secret     bytea not null,
  last_step  bigint not null default 0,   -- newest code used, so none works twice
  created_at timestamptz not null default now()
);
alter table public.door_secrets enable row level security;
-- No policies: only the functions below read or write it.
revoke all on table public.door_secrets from anon, authenticated;

-- The signed-in member's secret (made the first time), as hex.
create or replace function my_door_secret()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_me uuid := my_user_id();
  v_secret text;
begin
  if v_me is null then raise exception 'Log in first.'; end if;
  insert into public.door_secrets (user_id, secret) values (v_me, gen_random_bytes(20))
  on conflict (user_id) do nothing;
  select encode(secret, 'hex') into v_secret from public.door_secrets where user_id = v_me;
  return v_secret;
end;
$$;

create or replace function bnb_door_code(p_secret bytea, p_step bigint)
returns text
language plpgsql
immutable
set search_path = public, extensions
as $$
declare
  h bytea := hmac(int8send(p_step), p_secret, 'sha256');
  o integer := get_byte(h, 31) & 15;
  b bigint;
begin
  b := ((get_byte(h, o) & 127)::bigint << 24) | (get_byte(h, o + 1)::bigint << 16)
     | (get_byte(h, o + 2)::bigint << 8) | get_byte(h, o + 3)::bigint;
  return lpad((b % 100000000)::text, 8, '0');
end;
$$;

-- The kiosk scanned a door code. p_at: when, for a scan sent later because
-- the kiosk was offline (null = just now).
create or replace function kiosk_door_scan(p_code text, p_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_at timestamptz := coalesce(p_at, now());
  v_parts text[];
  v_member uuid;
  s public.door_secrets%rowtype;
  v_step bigint;
  v_hit bigint;
  v_day date;
  v_first text;
  desk constant text := ' Please see the front desk.';
begin
  if not is_kiosk() then raise exception 'This account can''t run the front door kiosk.'; end if;
  if p_at is not null and (p_at > now() + interval '5 minutes' or p_at < now() - interval '7 days') then
    return jsonb_build_object('ok', false, 'message', 'Too old to record (over a week ago). Add the visit by hand if needed.');
  end if;

  v_parts := regexp_match(trim(coalesce(p_code, '')), '^BNB-DOOR:([0-9a-fA-F-]{36}):([0-9]{8})$');
  if v_parts is null then
    if trim(coalesce(p_code, '')) like 'BNB-CHECKIN:%' then
      return jsonb_build_object('ok', false, 'message', 'That''s the old check-in code. Update the app, or open My Check-in Code again for the new one.');
    end if;
    return jsonb_build_object('ok', false, 'message', 'That isn''t a Bells n Barz check-in code.');
  end if;
  v_member := v_parts[1]::uuid;

  select * into s from public.door_secrets where user_id = v_member for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'We don''t recognise that code.' || desk);
  end if;

  -- A phone up to a minute fast or slow still works.
  v_step := floor(extract(epoch from v_at) / 30)::bigint;
  for i in -2..2 loop
    if bnb_door_code(s.secret, v_step + i) = v_parts[2] then v_hit := v_step + i; exit; end if;
  end loop;
  if v_hit is null then
    return jsonb_build_object('ok', false, 'message', 'That code has run out. Show the new one on your phone (its clock should be set automatically).');
  end if;
  if v_hit <= s.last_step then
    return jsonb_build_object('ok', false, 'message', 'That code was already used. Show the new one on your phone.');
  end if;
  update public.door_secrets set last_step = v_hit where user_id = v_member;

  v_day := (v_at at time zone 'Africa/Nairobi')::date;
  if v_day = gym_local_now()::date then
    return bnb_door_checkin(v_member);
  end if;
  -- Scanned on an earlier day while the kiosk was offline: just record it.
  select split_part(trim(full_name), ' ', 1) into v_first from public.users where id = v_member;
  insert into public.checkins (user_id, date) values (v_member, v_day) on conflict do nothing;
  return jsonb_build_object('ok', true, 'name', v_first, 'message', 'Recorded for ' || to_char(v_day, 'FMDy DD Mon') || '.');
end;
$$;

revoke all on function my_door_secret() from public, anon;
revoke all on function bnb_door_code(bytea, bigint) from public, anon, authenticated;
revoke all on function kiosk_door_scan(text, timestamptz) from public, anon;
grant execute on function my_door_secret() to authenticated;
grant execute on function kiosk_door_scan(text, timestamptz) to authenticated;
