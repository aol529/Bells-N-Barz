-- 151: workout feed, kudos and challenge badges (2026-12-12)
--
-- Strava-style ideas for Bells n Barz:
--   1. Workout feed: every finished workout (Finish workout pressed,
--      mls_history.finished_at) from the last 30 days, newest first, shown
--      as a card with three big numbers: sets, volume (kg x reps) and time.
--      Only totals go out, never the exercise list, weights per set or
--      notes. Names are first name + initial, like the leaderboard.
--      Members can take themselves off it (member_prefs.hide_from_feed);
--      they still see their own workouts.
--   2. Kudos: one tap on someone else's workout, tap again to take it back.
--      The owner gets one notification (and push) per person per workout.
--   3. Challenge badges: my_challenges() gives each challenge that has
--      started, the caller's own total over its dates and whether they hit
--      its target. A hit target is a badge, kept for good.
--
-- Members only (sql/149): the feed and kudos call bnb_require_membership().
-- my_challenges() is the caller's own numbers, so it stays open like the
-- leaderboard.
--
-- Tables are read and written only through these functions (RLS on, no
-- policies). Safe to re-run. Rollback at the bottom.

-- ---------------------------------------------------------------- prefs
alter table public.member_prefs add column if not exists hide_from_feed boolean not null default false;

-- ---------------------------------------------------------------- kudos
create table if not exists public.workout_kudos (
  history_id uuid not null references public.mls_history(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (history_id, user_id)
);
create index if not exists workout_kudos_user_idx on public.workout_kudos (user_id);
alter table public.workout_kudos enable row level security;
revoke all on public.workout_kudos from anon, authenticated;

create index if not exists mls_history_finished_idx on public.mls_history (finished_at desc) where finished_at is not null;

-- ---------------------------------------------------------------- stats
-- Totals for one saved session's exercises JSON. A set counts when it's
-- ticked or has reps typed; warm-ups (type 'w') don't. Volume uses sets
-- with a plain number for weight (stored in kg) and for reps.
create or replace function public.bnb_workout_stats(p_ex jsonb,
  out sets integer, out volume numeric, out exercises integer, out top_name text, out top_wt numeric)
language sql immutable set search_path = public as $$
  with e as (
    select x as ex
    from jsonb_array_elements(case when jsonb_typeof(p_ex) = 'array' then p_ex else '[]'::jsonb end) x
  ), s as (
    select trim(coalesce(e.ex->>'name', '')) as nm, st
    from e, jsonb_array_elements(case when jsonb_typeof(e.ex->'sets') = 'array' then e.ex->'sets' else '[]'::jsonb end) st
    where coalesce(st->>'type', '') <> 'w'
      and (st->'done' = 'true'::jsonb or coalesce(trim(st->>'reps'), '') <> '')
  ), n as (
    select nm,
      case when trim(coalesce(st->>'wt', '')) ~ '^\d{1,4}(\.\d+)?$' then trim(st->>'wt')::numeric end as wt,
      case when trim(coalesce(st->>'reps', '')) ~ '^\d{1,4}$' then trim(st->>'reps')::integer end as reps
    from s
  )
  select count(*)::integer,
         coalesce(round(sum(wt * reps)), 0),
         count(distinct lower(nm)) filter (where nm <> '')::integer,
         (select n2.nm from n n2 where n2.wt is not null and n2.nm <> '' order by n2.wt desc limit 1),
         max(wt)
  from n;
$$;
revoke all on function public.bnb_workout_stats(jsonb) from public, anon;
grant execute on function public.bnb_workout_stats(jsonb) to authenticated;

-- Minutes from "Started at" to Finish workout, when both are on the same
-- sensible session (5 min to 5 h); otherwise null and the card leaves it out.
create or replace function public.bnb_workout_minutes(p_date date, p_start text, p_finished timestamptz)
returns integer language sql immutable set search_path = public as $$
  select case
    when p_start ~ '^\d{1,2}:\d{2}$' and p_finished is not null then (
      select case when m between 5 and 300 then m end
      from (select floor(extract(epoch from ((p_finished at time zone 'Africa/Nairobi') - (p_date + p_start::time))) / 60)::integer as m) q)
  end;
$$;
revoke all on function public.bnb_workout_minutes(date, text, timestamptz) from public, anon;
grant execute on function public.bnb_workout_minutes(date, text, timestamptz) to authenticated;

-- ---------------------------------------------------------------- feed
create or replace function public.workout_feed(p_before timestamptz default null, p_limit integer default 20)
returns table(id uuid, member_id uuid, display_name text, avatar text, is_me boolean, day text, date_iso date,
              finished_at timestamptz, minutes integer, sets integer, volume numeric, exercises integer,
              top_name text, top_wt numeric, kudos integer, i_gave boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_me uuid := my_user_id();
begin
  if v_me is null then raise exception 'Not signed in.'; end if;
  perform public.bnb_require_membership();
  return query
  select h.id, h.member_id,
         split_part(trim(u.full_name), ' ', 1) ||
           coalesce(' ' || left(nullif(split_part(trim(u.full_name), ' ', 2), ''), 1) || '.', ''),
         u.avatar,
         h.member_id = v_me,
         h.day, h.date_iso, h.finished_at,
         public.bnb_workout_minutes(h.date_iso, h.start_time, h.finished_at),
         st.sets, st.volume, st.exercises, st.top_name, st.top_wt,
         (select count(*)::integer from workout_kudos k where k.history_id = h.id),
         exists (select 1 from workout_kudos k where k.history_id = h.id and k.user_id = v_me)
  from mls_history h
  join users u on u.id = h.member_id
  cross join lateral public.bnb_workout_stats(h.exercises) st
  where h.finished_at is not null
    and h.finished_at > now() - interval '30 days'
    and (p_before is null or h.finished_at < p_before)
    and u.status <> 'suspended' and u.archived_at is null
    and (h.member_id = v_me or not coalesce((select p.hide_from_feed from member_prefs p where p.member_id = u.id), false))
    and st.sets > 0
  order by h.finished_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
end $$;
revoke all on function public.workout_feed(timestamptz, integer) from public, anon;
grant execute on function public.workout_feed(timestamptz, integer) to authenticated;

-- Tap to give kudos, tap again to take it back. Returns the new count and
-- whether the caller has given one.
create or replace function public.toggle_workout_kudos(p_history_id uuid)
returns table(kudos integer, i_gave boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_me uuid := my_user_id();
  v_owner uuid;
  v_name text;
begin
  perform public.bnb_require_membership();
  if v_me is null then raise exception 'Not signed in.'; end if;
  select h.member_id into v_owner
  from mls_history h join users u on u.id = h.member_id
  where h.id = p_history_id and h.finished_at is not null
    and u.status <> 'suspended' and u.archived_at is null
    and not coalesce((select p.hide_from_feed from member_prefs p where p.member_id = u.id), false);
  if v_owner is null then raise exception 'That workout isn''t in the feed.'; end if;
  if v_owner = v_me then raise exception 'That''s your own workout.'; end if;

  delete from workout_kudos w where w.history_id = p_history_id and w.user_id = v_me;
  if not found then
    insert into workout_kudos (history_id, user_id) values (p_history_id, v_me);
    -- One notification per person per workout, even if they tap on and off.
    insert into engagement_sent (user_id, kind, key) values (v_me, 'kudos', p_history_id::text) on conflict do nothing;
    if found then
      select split_part(trim(coalesce(full_name, 'Someone')), ' ', 1) into v_name from users where id = v_me;
      insert into notifications (user_id, type, message, link_tab, ref)
      values (v_owner, 'kudos', v_name || ' gave you kudos for your workout 👏', 'feed', p_history_id::text);
    end if;
  end if;

  return query
  select (select count(*)::integer from workout_kudos w where w.history_id = p_history_id),
         exists (select 1 from workout_kudos w where w.history_id = p_history_id and w.user_id = v_me);
end $$;
revoke all on function public.toggle_workout_kudos(uuid) from public, anon;
grant execute on function public.toggle_workout_kudos(uuid) to authenticated;

-- First names of who gave kudos to one workout (shown when you tap the count).
create or replace function public.workout_kudos_names(p_history_id uuid)
returns table(display_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if my_user_id() is null then raise exception 'Not signed in.'; end if;
  perform public.bnb_require_membership();
  return query
  select split_part(trim(u.full_name), ' ', 1) ||
           coalesce(' ' || left(nullif(split_part(trim(u.full_name), ' ', 2), ''), 1) || '.', '')
  from workout_kudos k join users u on u.id = k.user_id
  where k.history_id = p_history_id
  order by k.created_at;
end $$;
revoke all on function public.workout_kudos_names(uuid) from public, anon;
grant execute on function public.workout_kudos_names(uuid) to authenticated;

-- ---------------------------------------------------------------- badges
-- Every challenge that has started, with the caller's own total over its
-- dates (same counting as leaderboard()) and whether they hit the target.
create or replace function public.my_challenges()
returns table(id uuid, title text, description text, metric text, target integer,
              starts_on date, ends_on date, my_total integer, earned boolean, finished boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_me uuid := my_user_id();
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if v_me is null then raise exception 'Not signed in.'; end if;
  return query
  select c.id, c.title, c.description, c.metric, c.target, c.starts_on, c.ends_on, t.n,
         coalesce(c.target, 0) > 0 and t.n >= c.target,
         c.ends_on < v_today
  from challenges c
  cross join lateral (
    select (case c.metric
      when 'checkins' then (select count(*) from checkins x where x.user_id = v_me and x.date between c.starts_on and c.ends_on)
      when 'sessions' then (select count(distinct h.date_iso) from mls_history h where h.member_id = v_me and h.date_iso between c.starts_on and c.ends_on)
      else (select coalesce(sum(l.delta), 0) from points_ledger l
            where l.user_id = v_me and l.delta > 0 and l.created_at::date between c.starts_on and c.ends_on)
    end)::integer as n
  ) t
  where c.starts_on <= v_today
  order by (c.ends_on >= v_today) desc, c.ends_on desc;
end $$;
revoke all on function public.my_challenges() from public, anon;
grant execute on function public.my_challenges() to authenticated;

-- ---------------------------------------------------------------- check
-- select * from workout_feed(null, 5);
-- select * from my_challenges();

-- ---------------------------------------------------------------- rollback
-- drop function if exists public.my_challenges();
-- drop function if exists public.workout_kudos_names(uuid);
-- drop function if exists public.toggle_workout_kudos(uuid);
-- drop function if exists public.workout_feed(timestamptz, integer);
-- drop function if exists public.bnb_workout_minutes(date, text, timestamptz);
-- drop function if exists public.bnb_workout_stats(jsonb);
-- drop table if exists public.workout_kudos;
-- alter table public.member_prefs drop column if exists hide_from_feed;
