-- ============================================================
-- 119: NUDGE RESULTS — do the reminders get people training?
-- Run after 118-scheduled-notices.sql. Safe to re-run.
--
-- For each kind of reminder over the last N days: how many went out,
-- how many were opened (tapped), and how many led to training within
-- 24 hours (a logged session or a door check-in on the day it went or
-- the next). Admin > Reports shows it on the website and in the app.
--
-- Kinds: weekly_recap, buddy_absent, cheer (sql/117), scheduled (sql/118,
-- one line per notice), and never_miss_twice — the app makes that one
-- on the phone, so the app logs it here in nudge_log.
-- ============================================================

-- Which notice a scheduled row came from, and when it was tapped.
alter table public.notifications add column if not exists ref text;
alter table public.notifications add column if not exists opened_at timestamptz;

-- Reminders the phone makes itself (no notifications row, no push).
create table if not exists public.nudge_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('never_miss_twice')),
  sent_at timestamptz not null default now(),
  opened_at timestamptz
);
create index if not exists nudge_log_sent on public.nudge_log (sent_at);
alter table public.nudge_log enable row level security;
-- No policies: only the functions below touch it.

create or replace function log_local_nudge(p_kind text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  v_id uuid;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  insert into nudge_log (user_id, kind) values (caller, p_kind) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function log_local_nudge(text) from public, anon;
grant execute on function log_local_nudge(text) to authenticated;

-- A tap on a notification (push or inbox), or on the phone's own nudge.
create or replace function mark_nudge_opened(p_notification_id uuid default null, p_nudge_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
begin
  if caller is null then return; end if;
  if p_notification_id is not null then
    update notifications set opened_at = coalesce(opened_at, now()), read = true
     where id = p_notification_id and user_id = caller;
  end if;
  if p_nudge_id is not null then
    update nudge_log set opened_at = coalesce(opened_at, now())
     where id = p_nudge_id and user_id = caller;
  end if;
end;
$$;
revoke all on function mark_nudge_opened(uuid, uuid) from public, anon;
grant execute on function mark_nudge_opened(uuid, uuid) to authenticated;

-- 118's delivery, now noting which notice each row came from.
create or replace function deliver_notice(p_id uuid, p_key text, p_manual boolean)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n record;
  m record;
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
  v_sent integer := 0;
begin
  select * into n from scheduled_notices where id = p_id;
  if not found then return 0; end if;
  insert into scheduled_notice_runs (notice_id, run_key, manual) values (p_id, p_key, p_manual) on conflict do nothing;
  if not found then return 0; end if;
  for m in select * from notice_audience(n.who, n.created_by, n.inactive_days) loop
    if (select count(*) from notifications x where x.user_id = m.id and x.type = 'scheduled'
          and (x.created_at at time zone 'Africa/Nairobi')::date = v_today) >= 2 then
      continue;
    end if;
    insert into notifications (user_id, type, message, link_tab, ref)
    values (m.id, 'scheduled', replace(n.message, '{first}', coalesce(nullif(m.first, ''), 'there')), n.link_tab, p_id::text);
    v_sent := v_sent + 1;
  end loop;
  update scheduled_notice_runs set sent_count = v_sent where notice_id = p_id and run_key = p_key;
  update scheduled_notices set last_sent_at = now(), last_sent_count = v_sent,
         active = case when repeat = 'once' and not p_manual then false else active end
   where id = p_id;
  return v_sent;
end;
$$;
revoke all on function deliver_notice(uuid, text, boolean) from public, anon, authenticated;

-- The report. Admins and front desk.
create or replace function nudge_results(p_days integer default 30)
returns table (kind text, label text, sent integer, opened integer, trained integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (is_admin() or is_front_office()) then raise exception 'Only admins can see this.'; end if;
  return query
  with sent as (
    select n.type as kind,
           case when n.type = 'scheduled' then coalesce((select s.title from scheduled_notices s where s.id::text = n.ref), 'Deleted notice') end as label,
           n.user_id, (n.created_at at time zone 'Africa/Nairobi')::date as day, n.opened_at
    from notifications n
    where n.type in ('weekly_recap', 'buddy_absent', 'cheer', 'scheduled')
      and n.created_at > now() - make_interval(days => p_days)
    union all
    select l.kind, null, l.user_id, (l.sent_at at time zone 'Africa/Nairobi')::date, l.opened_at
    from nudge_log l
    where l.sent_at > now() - make_interval(days => p_days)
  )
  select s.kind,
         coalesce(s.label, case s.kind
           when 'never_miss_twice' then 'Never miss twice (app)'
           when 'weekly_recap' then 'Sunday fresh week'
           when 'buddy_absent' then 'Buddy alert (to the buddies)'
           when 'cheer' then '💪 cheer received'
           else s.kind end),
         count(*)::int,
         count(s.opened_at)::int,
         count(*) filter (where exists (
           select 1 from mls_history h where h.member_id = s.user_id and h.date_iso between s.day and s.day + 1
           union all
           select 1 from checkins c where c.user_id = s.user_id and c.date between s.day and s.day + 1))::int
  from sent s
  group by s.kind, s.label
  order by count(*) desc;
end;
$$;
revoke all on function nudge_results(integer) from public, anon;
grant execute on function nudge_results(integer) to authenticated;

-- ============================================================
-- Check (as an admin):  select * from nudge_results(30);
-- Note: for buddy alerts the "trained" column is the buddy who got the
-- alert, not the member who was away; it shows whether alerts stir the group.
-- Undo:
--   drop function if exists nudge_results(integer), mark_nudge_opened(uuid, uuid), log_local_nudge(text);
--   drop table if exists nudge_log;
--   alter table notifications drop column if exists ref, drop column if exists opened_at;
--   then re-run sql/118 to put its deliver_notice back.
-- ============================================================
