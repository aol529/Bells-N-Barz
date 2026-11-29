-- ============================================================
-- 118: SCHEDULED NOTICES — staff write, schedule and pause messages
-- Run after 117-engagement.sql. Safe to re-run.
--
-- Coach > Scheduled on the staff page. Each notice has:
--   who          'my_clients' (members whose coach is the author) or
--                'everyone' (all active members; admins and front desk only)
--   inactive_days optional: only those with no session or check-in for
--                at least this many days
--   repeat       'once' at send_at, 'daily' at send_time, or 'weekly' on
--                the chosen weekdays (0 = Sunday … 6 = Saturday) at send_time
--   starts_on / ends_on  optional date range for daily and weekly
--   active       pause and resume without deleting
-- Times are Nairobi time. {first} in the message becomes the member's
-- first name. A run that misses its time by more than 2 hours (the
-- server was down) is skipped rather than sent late.
--
-- Members are protected from too much: at most 2 scheduled notices a
-- day each, whatever staff set up. Everything goes out as a row in
-- notifications (type 'scheduled'), so push and the inbox pick it up.
-- ============================================================

create table if not exists public.scheduled_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 80),
  message text not null check (length(trim(message)) between 1 and 500),
  link_tab text check (link_tab is null or link_tab in ('workout', 'schedule', 'inbox', 'accountability', 'billing', 'mealplan', 'wall')),
  who text not null default 'my_clients' check (who in ('my_clients', 'everyone')),
  inactive_days integer check (inactive_days is null or inactive_days between 1 and 365),
  repeat text not null default 'once' check (repeat in ('once', 'daily', 'weekly')),
  send_at timestamptz,
  send_time time,
  weekdays smallint[] not null default '{}',
  starts_on date,
  ends_on date,
  active boolean not null default true,
  created_by uuid not null default my_user_id() references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_sent_count integer,
  constraint scheduled_notices_when check (
    (repeat = 'once' and send_at is not null) or
    (repeat = 'daily' and send_time is not null) or
    (repeat = 'weekly' and send_time is not null and cardinality(weekdays) > 0 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
  ),
  constraint scheduled_notices_range check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create table if not exists public.scheduled_notice_runs (
  notice_id uuid not null references public.scheduled_notices(id) on delete cascade,
  run_key text not null,
  sent_count integer not null default 0,
  manual boolean not null default false,
  ran_at timestamptz not null default now(),
  primary key (notice_id, run_key)
);

-- Who may see and change what: admins and front desk everything; a coach
-- their own notices, and only to their own clients.
create or replace function can_manage_notice(p_created_by uuid, p_who text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_staff() and (is_admin() or is_front_office() or (p_created_by = my_user_id() and p_who = 'my_clients'));
$$;

alter table public.scheduled_notices enable row level security;
drop policy if exists "staff read notices" on public.scheduled_notices;
create policy "staff read notices" on public.scheduled_notices for select
  using (is_staff() and (is_admin() or is_front_office() or created_by = my_user_id()));
drop policy if exists "staff add notices" on public.scheduled_notices;
create policy "staff add notices" on public.scheduled_notices for insert
  with check (created_by = my_user_id() and can_manage_notice(created_by, who));
drop policy if exists "staff change notices" on public.scheduled_notices;
create policy "staff change notices" on public.scheduled_notices for update
  using (can_manage_notice(created_by, 'my_clients') or can_manage_notice(created_by, who))
  with check (can_manage_notice(created_by, who));
drop policy if exists "staff delete notices" on public.scheduled_notices;
create policy "staff delete notices" on public.scheduled_notices for delete
  using (can_manage_notice(created_by, 'my_clients') or can_manage_notice(created_by, who));
grant select, insert, update, delete on public.scheduled_notices to authenticated;

alter table public.scheduled_notice_runs enable row level security;
drop policy if exists "staff read runs" on public.scheduled_notice_runs;
create policy "staff read runs" on public.scheduled_notice_runs for select
  using (exists (select 1 from public.scheduled_notices n where n.id = notice_id));  -- same rows as the notice itself
grant select on public.scheduled_notice_runs to authenticated;

-- Keep updated_at honest and the author fixed.
create or replace function scheduled_notices_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.created_by := old.created_by; end if;
  return new;
end;
$$;
drop trigger if exists scheduled_notices_touch on public.scheduled_notices;
create trigger scheduled_notices_touch before insert or update on public.scheduled_notices
  for each row execute function scheduled_notices_touch();

-- ---------------- who gets it ----------------

create or replace function notice_audience(p_who text, p_author uuid, p_inactive_days integer)
returns table (id uuid, first text)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, split_part(trim(coalesce(u.full_name, '')), ' ', 1)
  from users u
  where u.roles && array['member']::text[] and u.status <> 'suspended' and u.archived_at is null
    and (p_who = 'everyone' or u.trainer_id = p_author)
    and (p_inactive_days is null or not exists (
      select 1 from mls_history h where h.member_id = u.id
        and h.date_iso > (now() at time zone 'Africa/Nairobi')::date - p_inactive_days
      union all
      select 1 from checkins c where c.user_id = u.id
        and c.date > (now() at time zone 'Africa/Nairobi')::date - p_inactive_days));
$$;
revoke all on function notice_audience(text, uuid, integer) from public, anon, authenticated;

-- How many would get it right now (for the form's preview).
create or replace function preview_notice_audience(p_who text, p_inactive_days integer default null)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not can_manage_notice(my_user_id(), p_who) then raise exception 'You can only send to your own clients.'; end if;
  return (select count(*) from notice_audience(p_who, my_user_id(), p_inactive_days));
end;
$$;
grant execute on function preview_notice_audience(text, integer) to authenticated;

-- ---------------- sending ----------------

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
    -- At most 2 scheduled notices a member a day.
    if (select count(*) from notifications x where x.user_id = m.id and x.type = 'scheduled'
          and (x.created_at at time zone 'Africa/Nairobi')::date = v_today) >= 2 then
      continue;
    end if;
    insert into notifications (user_id, type, message, link_tab)
    values (m.id, 'scheduled', replace(n.message, '{first}', coalesce(nullif(m.first, ''), 'there')), n.link_tab);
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

-- The scheduler: every 5 minutes.
create or replace function run_scheduled_notices()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamp := now() at time zone 'Africa/Nairobi';
  v_today date := v_now::date;
  v_total integer := 0;
  n record;
  v_at timestamp;
begin
  for n in select * from scheduled_notices where active loop
    if n.repeat = 'once' then
      if n.send_at <= now() and n.send_at > now() - interval '2 hours' then
        v_total := v_total + deliver_notice(n.id, 'once', false);
      elsif n.send_at <= now() - interval '2 hours' then
        update scheduled_notices set active = false where id = n.id;  -- missed: don't send it late
      end if;
    else
      if (n.starts_on is not null and v_today < n.starts_on) or (n.ends_on is not null and v_today > n.ends_on) then continue; end if;
      if n.repeat = 'weekly' and not (extract(dow from v_today)::smallint = any(n.weekdays)) then continue; end if;
      v_at := v_today + n.send_time;
      if v_now >= v_at and v_now < v_at + interval '2 hours' then
        v_total := v_total + deliver_notice(n.id, v_today::text, false);
      end if;
    end if;
  end loop;
  return v_total;
end;
$$;
revoke all on function run_scheduled_notices() from public, anon, authenticated;

-- "Send now" on the form: once per notice every 10 minutes.
create or replace function send_notice_now(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n record;
begin
  select * into n from scheduled_notices where id = p_id;
  if not found or not can_manage_notice(n.created_by, n.who) then raise exception 'You can''t send that notice.'; end if;
  if exists (select 1 from scheduled_notice_runs r where r.notice_id = p_id and r.manual and r.ran_at > now() - interval '10 minutes') then
    raise exception 'That notice was just sent. Try again in a few minutes.';
  end if;
  return deliver_notice(p_id, 'now:' || extract(epoch from now())::bigint, true);
end;
$$;
grant execute on function send_notice_now(uuid) to authenticated;

do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available (%).', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'bnb-scheduled-notices';
    perform cron.schedule('bnb-scheduled-notices', '*/5 * * * *', 'select public.run_scheduled_notices();');
  end if;
end;
$$;

-- ============================================================
-- Check:
--   select jobname, schedule from cron.job;     -- bnb-scheduled-notices listed
--   select title, repeat, active, last_sent_at, last_sent_count from scheduled_notices;
-- Undo:
--   select cron.unschedule('bnb-scheduled-notices');
--   drop function if exists run_scheduled_notices(), send_notice_now(uuid), deliver_notice(uuid, text, boolean),
--     preview_notice_audience(text, integer), notice_audience(text, uuid, integer), can_manage_notice(uuid, text),
--     scheduled_notices_touch() cascade;
--   drop table if exists scheduled_notice_runs, scheduled_notices;
-- ============================================================
