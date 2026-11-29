-- ============================================================
-- 117: ENGAGEMENT — fresh-week message, buddy alerts, 💪 cheers
-- Run after 116-comeback-points.sql. Safe to re-run.
--
-- 1. Sunday fresh week (the week runs Sunday to Saturday, like the
--    app's week bar): from 07:00 Nairobi time each member who trained
--    or checked in during the last 8 weeks gets last week's count and
--    a fresh-start line. Members can switch it off (member_prefs).
-- 2. Buddy alert (opt-in, off by default): from 18:00, when a member
--    who shares their absences hasn't trained or checked in for 3 to
--    14 days, their active accountability-group buddies are told once
--    for that absence, with a nudge to send a 💪.
-- 3. send_cheer(user): a buddy (or coach) sends a 💪 direct message
--    with its own notification. Once a day per person.
--
-- "Active" here means a logged session (mls_history) or a door
-- check-in (checkins), so members who never log still count.
-- Everything is a row in notifications, so phone push (sql/86) and
-- the inbox pick it up like any other notice.
-- ============================================================

-- ---------------- preferences ----------------

-- member_prefs already exists (sql/84: one row per member, key member_id,
-- members manage their own row under RLS). Two more switches on it.
alter table public.member_prefs add column if not exists share_absence boolean not null default false;
alter table public.member_prefs add column if not exists weekly_recap boolean not null default true;

create or replace function my_prefs()
returns table (share_absence boolean, weekly_recap boolean)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p.share_absence, false), coalesce(p.weekly_recap, true)
  from (select my_user_id() as id) me
  left join public.member_prefs p on p.member_id = me.id
  where me.id is not null;
$$;

create or replace function set_my_prefs(p_share_absence boolean default null, p_weekly_recap boolean default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  insert into public.member_prefs (member_id, share_absence, weekly_recap)
  values (caller, coalesce(p_share_absence, false), coalesce(p_weekly_recap, true))
  on conflict (member_id) do update set
    share_absence = coalesce(p_share_absence, member_prefs.share_absence),
    weekly_recap  = coalesce(p_weekly_recap, member_prefs.weekly_recap),
    updated_at = now();
end;
$$;
revoke all on function my_prefs() from public, anon;
revoke all on function set_my_prefs(boolean, boolean) from public, anon;
grant execute on function my_prefs() to authenticated;
grant execute on function set_my_prefs(boolean, boolean) to authenticated;

-- ---------------- what was sent (so nothing goes twice) ----------------

create table if not exists public.engagement_sent (
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);
alter table public.engagement_sent enable row level security;
-- No policies: only the functions below (security definer) touch it.

-- ---------------- the scheduled run ----------------

create or replace function send_engagement()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamp := now() at time zone 'Africa/Nairobi';
  v_today date := v_now::date;
  v_hour int := extract(hour from v_now)::int;
  v_sent integer := 0;
  r record;
  b record;
  v_msg text;
  v_first text;
begin
  -- 1. Sunday fresh week, from 07:00.
  if extract(dow from v_today) = 0 and v_hour >= 7 then
    for r in
      with active as (
        select member_id as uid, date_iso as d from mls_history where date_iso >= v_today - 56 and date_iso < v_today
        union
        select user_id, date from checkins where date >= v_today - 56 and date < v_today
      )
      select u.id, split_part(trim(coalesce(u.full_name, '')), ' ', 1) as first,
             count(distinct a.d) filter (where a.d >= v_today - 7) as last_week,
             count(distinct a.d) filter (where a.d >= v_today - 14 and a.d < v_today - 7) as week_before
      from users u
      join active a on a.uid = u.id
      left join member_prefs p on p.member_id = u.id
      where u.roles && array['member']::text[] and u.status <> 'suspended' and u.archived_at is null
        and coalesce(p.weekly_recap, true)
      group by u.id, u.full_name
    loop
      insert into engagement_sent (user_id, kind, key) values (r.id, 'weekly_recap', v_today::text)
      on conflict do nothing;
      if not found then continue; end if;
      v_first := case when r.first <> '' then r.first || ', ' else '' end;
      v_msg := case
        when r.last_week = 0 then
          v_first || 'last week was quiet, and that''s okay. New week, fresh start: one session puts you on the board.'
        when r.last_week > r.week_before then
          v_first || 'last week: ' || r.last_week || ' session' || case when r.last_week = 1 then '' else 's' end
          || ', up from ' || r.week_before || '. New week, empty bar. Let''s load it.'
        else
          v_first || 'last week: ' || r.last_week || ' session' || case when r.last_week = 1 then '' else 's' end
          || '. New week, empty bar. Let''s load it.'
      end;
      insert into notifications (user_id, type, message, link_tab) values (r.id, 'weekly_recap', v_msg, 'workout');
      v_sent := v_sent + 1;
    end loop;
  end if;

  -- 2. Buddy alerts, from 18:00, for members who said yes.
  if v_hour >= 18 then
    for r in
      with active as (
        select member_id as uid, date_iso as d from mls_history where date_iso >= v_today - 45
        union
        select user_id, date from checkins where date >= v_today - 45
      ), last as (
        select uid, max(d) as last_day from active group by uid
      )
      select u.id, split_part(trim(coalesce(u.full_name, 'Your buddy')), ' ', 1) as first, l.last_day,
             (v_today - l.last_day) as away
      from member_prefs p
      join users u on u.id = p.member_id
      join last l on l.uid = u.id
      where p.share_absence
        and u.status <> 'suspended' and u.archived_at is null
        and v_today - l.last_day between 3 and 14
        -- Only someone who had been coming: 2+ active days in the 3 weeks before they stopped.
        and (select count(distinct a.d) from active a where a.uid = u.id and a.d > l.last_day - 21) >= 2
    loop
      insert into engagement_sent (user_id, kind, key) values (r.id, 'buddy_alert', r.last_day::text)
      on conflict do nothing;
      if not found then continue; end if;
      for b in
        select distinct mine.user_id as buddy
        from accountability_group_members theirs
        join accountability_group_members mine on mine.group_id = theirs.group_id
        where theirs.user_id = r.id and theirs.status = 'active'
          and mine.status = 'active' and mine.user_id <> r.id
      loop
        insert into notifications (user_id, type, message, link_tab)
        values (b.buddy, 'buddy_absent',
          r.first || ' hasn''t trained in ' || r.away || ' days. A quick 💪 from you could get them back.', 'accountability');
        v_sent := v_sent + 1;
      end loop;
    end loop;
  end if;

  return v_sent;
end;
$$;
revoke all on function send_engagement() from public, anon, authenticated;

-- ---------------- 💪 cheer ----------------

create or replace function send_cheer(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  caller_name text;
  lo uuid;
  hi uuid;
  v_thread uuid;
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  if p_user_id is null or p_user_id = caller then raise exception 'Pick someone else to cheer.'; end if;
  -- Buddies in an active group together, or staff.
  if not is_staff() and not exists (
    select 1 from accountability_group_members a
    join accountability_group_members b on b.group_id = a.group_id
    where a.user_id = caller and a.status = 'active' and b.user_id = p_user_id and b.status = 'active'
  ) then
    raise exception 'You can only cheer your training buddies.';
  end if;
  -- Once a day per person: false means it was already sent today.
  insert into engagement_sent (user_id, kind, key) values (caller, 'cheer', p_user_id::text || '|' || v_today::text)
  on conflict do nothing;
  if not found then return false; end if;

  lo := least(caller, p_user_id); hi := greatest(caller, p_user_id);
  select id into v_thread from dm_threads where user_a = lo and user_b = hi;
  if v_thread is null then
    insert into dm_threads (user_a, user_b) values (lo, hi) returning id into v_thread;
  end if;
  insert into dm_messages (thread_id, sender_id, body) values (v_thread, caller, '💪 Missing you on the floor. Come train!');
  update dm_threads set updated_at = now(), last_sender_id = caller where id = v_thread;

  select split_part(trim(coalesce(full_name, 'Someone')), ' ', 1) into caller_name from users where id = caller;
  insert into notifications (user_id, type, message, link_tab)
  values (p_user_id, 'cheer', caller_name || ' sent you a 💪. See you on the floor?', 'inbox');
  return true;
end;
$$;
revoke all on function send_cheer(uuid) from public, anon;
grant execute on function send_cheer(uuid) to authenticated;

-- ---------------- schedule ----------------

do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available (%).', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'bnb-engagement';
    perform cron.schedule('bnb-engagement', '*/15 * * * *', 'select public.send_engagement();');
  end if;
end;
$$;

-- ============================================================
-- Check:
--   select jobname, schedule from cron.job;            -- bnb-engagement listed
--   select * from my_prefs();                          -- as a member: false, true
--   select kind, count(*) from engagement_sent group by kind;
-- Undo:
--   select cron.unschedule('bnb-engagement');
--   drop function if exists send_engagement(), send_cheer(uuid), my_prefs(), set_my_prefs(boolean, boolean);
--   drop table if exists engagement_sent;
--   alter table member_prefs drop column if exists share_absence, drop column if exists weekly_recap;
-- ============================================================
