-- 149: members-only online features (2026-12-07)
--
-- The website's Workout tab is free for everyone (browser-only for guests).
-- The online features are for paying members: booking classes and 1-on-1s,
-- waitlists, switching bookings, all messaging (staff, direct, groups),
-- teams, Wall posts and likes, coach ratings, cheers and reactions.
--
-- Rule (owner's decision): staff/trainers/admins always; members whose
-- users.mstatus is 'active' or 'overdue' (overdue keeps access while the
-- front desk chases payment). Pending, blank, 'hold' (frozen) and
-- 'cancelled' are locked. Not signed in: each function's own
-- "Not signed in." check still answers.
--
-- Left open on purpose: cancelling bookings, reading your own history and
-- messages, the shop, paying/renewing, freeze requests, profile, reporting
-- a message or post, declining a team invite.
--
-- The website and the BnB Android app use the same functions, so both get
-- the lock. Error text (shown by the clients): "Members only: join or renew
-- your membership to unlock this."  hint = 'membership_required'.
--
-- Safe to re-run: a function that already calls bnb_require_membership()
-- is left alone. Rollback at the bottom.

create or replace function public.has_membership()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff()
      or exists (select 1 from public.users u
                 where u.id = public.my_user_id() and u.mstatus in ('active', 'overdue'));
$$;
revoke all on function public.has_membership() from public, anon;
grant execute on function public.has_membership() to authenticated;

create or replace function public.bnb_require_membership()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_user_id() is null then return; end if;   -- the caller's own sign-in check answers
  if not public.has_membership() then
    raise exception using errcode = 'P0001',
      message = 'Members only: join or renew your membership to unlock this.',
      hint = 'membership_required';
  end if;
end $$;
revoke all on function public.bnb_require_membership() from public, anon;
grant execute on function public.bnb_require_membership() to authenticated;

-- Put the check first in each function body (right after its first BEGIN).
do $$
declare
  f record;
  def text;
  guard text;
begin
  for f in
    select p.oid, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'book_class', 'book_pt_slot', 'join_pt_waitlist', 'switch_class_booking', 'switch_pt_booking',
      'send_message', 'send_direct_message', 'send_group_message', 'create_chat_group', 'add_chat_group_members',
      'accountability_connect', 'accountability_respond',
      'wall_post', 'wall_like', 'rate_coach', 'send_cheer',
      'toggle_dm_reaction', 'toggle_group_reaction', 'toggle_message_reaction')
  loop
    if position('bnb_require_membership' in (select prosrc from pg_proc where oid = f.oid)) > 0 then
      continue;
    end if;
    -- Declining a team invite stays open; accepting needs membership.
    guard := case when f.proname = 'accountability_respond'
                  then E'\n  if accept then perform public.bnb_require_membership(); end if;'
                  else E'\n  perform public.bnb_require_membership();' end;
    def := pg_get_functiondef(f.oid);
    def := regexp_replace(def, '(\$function\$.*?\mbegin\M)', '\1' || guard, 'is');
    if position('bnb_require_membership' in def) = 0 then
      raise exception 'Could not add the membership check to %', f.proname;
    end if;
    execute def;
  end loop;
end $$;

-- Rollback (run by hand if ever needed):
-- do $$ declare f record; def text; begin
--   for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--            where n.nspname = 'public' and p.prosrc like '%bnb_require_membership%' and p.proname <> 'bnb_require_membership'
--   loop
--     def := pg_get_functiondef(f.oid);
--     def := regexp_replace(def, E'\n  if accept then perform public.bnb_require_membership\\(\\); end if;', '', 'g');
--     def := regexp_replace(def, E'\n  perform public.bnb_require_membership\\(\\);', '', 'g');
--     execute def;
--   end loop; end $$;
