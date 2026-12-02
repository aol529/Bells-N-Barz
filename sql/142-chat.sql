-- =========================================================================
-- 142: chat — reply, unsend, block, report, mute, search, coach reply time.
-- Three kinds of chat: 'coach' (messages / message_threads), 'dm'
-- (dm_messages / dm_threads) and 'group' (chat_group_messages).
--
--   reply_to      a message can quote an earlier one in the same chat.
--   unsend        the sender takes a message back for everyone within 15
--                 minutes (unsend_message); an admin can remove any
--                 reported message (resolve_message_report). The row stays
--                 so replies to it read "unsent" / "removed by the gym".
--   user_blocks   a member blocks another member: neither can send the
--                 other a direct message. Staff can't be blocked (members
--                 report staff to the gym instead).
--   message_reports  any message can be reported; admins are notified and
--                 review them in Admin > Chat reports.
--   chat_mutes    no alerts for one chat (for a while, or until unmuted);
--                 the send functions skip muted people.
--   search_my_messages  words across every chat the person is in.
--   coach_profiles.reply_time  "Usually replies within …", set by coaches.
-- =========================================================================

-- ---------------- Columns ----------------
alter table public.messages            add column if not exists reply_to uuid references public.messages(id) on delete set null;
alter table public.dm_messages         add column if not exists reply_to uuid references public.dm_messages(id) on delete set null;
alter table public.chat_group_messages add column if not exists reply_to uuid references public.chat_group_messages(id) on delete set null;
alter table public.messages            add column if not exists deleted_at timestamptz;
alter table public.dm_messages         add column if not exists deleted_at timestamptz;
alter table public.chat_group_messages add column if not exists deleted_at timestamptz;
alter table public.messages            add column if not exists removed_by_gym boolean not null default false;
alter table public.dm_messages         add column if not exists removed_by_gym boolean not null default false;
alter table public.chat_group_messages add column if not exists removed_by_gym boolean not null default false;
alter table public.coach_profiles      add column if not exists reply_time text not null default '';

-- ---------------- Blocks ----------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists "own blocks" on public.user_blocks;
create policy "own blocks" on public.user_blocks for select to authenticated using (blocker_id = my_user_id());
grant select on public.user_blocks to authenticated;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)); $$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;

create or replace function public.block_user(p_user uuid, p_block boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := my_user_id();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_user = me then raise exception 'You can''t block yourself.'; end if;
  if p_block then
    if exists (select 1 from public.users where id = p_user and roles && array['admin','staff','trainer']::text[]) then
      raise exception 'Gym staff can''t be blocked. If a staff member made you uncomfortable, report the message or tell the gym.';
    end if;
    insert into public.user_blocks (blocker_id, blocked_id) values (me, p_user) on conflict do nothing;
  else
    delete from public.user_blocks where blocker_id = me and blocked_id = p_user;
  end if;
end;
$$;

-- Names of the people I've blocked (for the unblock list).
create or replace function public.my_blocks()
returns table (user_id uuid, full_name text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.blocked_id, u.full_name, b.created_at from public.user_blocks b join public.users u on u.id = b.blocked_id
  where b.blocker_id = my_user_id() order by b.created_at desc;
$$;

-- ---------------- Mutes ----------------
create table if not exists public.chat_mutes (
  user_id uuid not null references public.users(id) on delete cascade,
  conv    text not null,          -- 'coach:<thread id>', 'dm:<thread id>', 'grp:<group id>'
  until   timestamptz,            -- null: until unmuted
  primary key (user_id, conv)
);
alter table public.chat_mutes enable row level security;
drop policy if exists "own mutes" on public.chat_mutes;
create policy "own mutes" on public.chat_mutes for all to authenticated using (user_id = my_user_id()) with check (user_id = my_user_id());
grant select, insert, update, delete on public.chat_mutes to authenticated;

create or replace function public.is_muted(p_user uuid, p_conv text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.chat_mutes where user_id = p_user and conv = p_conv and (until is null or until > now())); $$;
revoke all on function public.is_muted(uuid, text) from public, anon, authenticated;

-- ---------------- Sending (now with a reply, blocks and mutes) ----------------
drop function if exists public.send_direct_message(uuid, text, jsonb);
create or replace function public.send_direct_message(p_recipient_id uuid, p_body text, p_attachment jsonb default null, p_reply_to uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  caller_name text;
  lo uuid;
  hi uuid;
  found_thread uuid;
  what text;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  if p_recipient_id is null then raise exception 'A recipient is required.'; end if;
  if p_recipient_id = caller then raise exception 'You cannot message yourself.'; end if;
  if not exists (select 1 from public.users where id = p_recipient_id) then raise exception 'That user could not be found.'; end if;
  if is_blocked_between(caller, p_recipient_id) then raise exception 'You can''t message this person.'; end if;
  if p_attachment is not null and not message_attachment_ok(p_attachment) then raise exception 'That file could not be attached.'; end if;
  if trim(coalesce(p_body, '')) = '' and p_attachment is null then raise exception 'Message cannot be empty.'; end if;

  lo := least(caller, p_recipient_id);
  hi := greatest(caller, p_recipient_id);
  select id into found_thread from public.dm_threads where user_a = lo and user_b = hi;
  if found_thread is null then
    insert into public.dm_threads (user_a, user_b) values (lo, hi) returning id into found_thread;
  end if;
  if p_reply_to is not null and not exists (select 1 from public.dm_messages where id = p_reply_to and thread_id = found_thread) then
    p_reply_to := null;
  end if;

  insert into public.dm_messages (thread_id, sender_id, body, attachment, reply_to)
  values (found_thread, caller, trim(coalesce(p_body, '')), p_attachment, p_reply_to);
  update public.dm_threads set updated_at = now(), last_sender_id = caller where id = found_thread;

  if not is_muted(p_recipient_id, 'dm:' || found_thread) then
    select full_name into caller_name from public.users where id = caller;
    what := case when p_attachment is null then 'a message'
                 when p_attachment->>'type' like 'image/%' then 'a photo' else 'a file' end;
    insert into public.notifications (user_id, type, message, link_tab)
    values (p_recipient_id, 'new_direct_message', coalesce(caller_name, 'Someone') || ' sent you ' || what || '.', 'inbox');
  end if;
  return found_thread;
end;
$$;

drop function if exists public.send_group_message(uuid, text, jsonb);
create or replace function public.send_group_message(p_group_id uuid, p_body text, p_attachment jsonb default null, p_reply_to uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := my_user_id();
  my_name text;
  gname text;
  mid uuid;
  what text;
begin
  if me is null then raise exception 'Not signed in.'; end if;
  if not is_chat_group_member(p_group_id) then raise exception 'You''re not in that group.'; end if;
  if p_attachment is not null and not message_attachment_ok(p_attachment) then raise exception 'That file could not be attached.'; end if;
  if trim(coalesce(p_body, '')) = '' and p_attachment is null then raise exception 'Message cannot be empty.'; end if;
  if p_reply_to is not null and not exists (select 1 from public.chat_group_messages where id = p_reply_to and group_id = p_group_id) then
    p_reply_to := null;
  end if;

  insert into public.chat_group_messages (group_id, sender_id, body, attachment, reply_to)
    values (p_group_id, me, trim(coalesce(p_body, '')), p_attachment, p_reply_to) returning id into mid;
  update public.chat_groups set updated_at = now(), last_sender_id = me
    where id = p_group_id returning name into gname;
  update public.chat_group_members set read_at = now()
    where group_id = p_group_id and user_id = me;

  select full_name into my_name from public.users where id = me;
  what := case when p_attachment is null then 'a message'
               when p_attachment->>'type' like 'image/%' then 'a photo' else 'a file' end;
  -- Not to people who muted the group, or who blocked the sender.
  insert into public.notifications (user_id, type, message, link_tab)
    select m.user_id, 'new_group_message', coalesce(my_name, 'Someone') || ' sent ' || what || ' in "' || gname || '".', 'inbox'
    from public.chat_group_members m
    where m.group_id = p_group_id and m.user_id <> me
      and not is_muted(m.user_id, 'grp:' || p_group_id)
      and not exists (select 1 from public.user_blocks b where b.blocker_id = m.user_id and b.blocked_id = me);
  return mid;
end;
$$;

drop function if exists public.send_message(uuid, text, jsonb);
create or replace function public.send_message(p_member_id uuid, p_body text, p_attachment jsonb default null, p_reply_to uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  caller_staff boolean;
  target_member uuid;
  caller_name text;
  found_thread uuid;
  what text;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  if p_attachment is not null and not message_attachment_ok(p_attachment) then raise exception 'That file could not be attached.'; end if;
  if trim(coalesce(p_body, '')) = '' and p_attachment is null then raise exception 'Message cannot be empty.'; end if;

  caller_staff := is_staff();
  if caller_staff then
    if p_member_id is null then raise exception 'A member must be specified.'; end if;
    if not can_see_member(p_member_id) then raise exception 'That member isn''t one of your clients.'; end if;
    target_member := p_member_id;
  else
    target_member := caller;
  end if;

  select id into found_thread from public.message_threads where member_id = target_member;
  if found_thread is null then
    insert into public.message_threads (member_id) values (target_member) returning id into found_thread;
  end if;
  if p_reply_to is not null and not exists (select 1 from public.messages where id = p_reply_to and thread_id = found_thread) then
    p_reply_to := null;
  end if;

  insert into public.messages (thread_id, sender_id, sender_is_staff, body, attachment, reply_to)
  values (found_thread, caller, caller_staff, trim(coalesce(p_body, '')), p_attachment, p_reply_to);
  update public.message_threads set updated_at = now(), last_sender_is_staff = caller_staff where id = found_thread;

  select full_name into caller_name from public.users where id = caller;
  what := case when p_attachment is null then 'a message'
               when p_attachment->>'type' like 'image/%' then 'a photo' else 'a file' end;
  if caller_staff then
    if not is_muted(target_member, 'coach:' || found_thread) then
      insert into public.notifications (user_id, type, message, link_tab)
      values (target_member, 'new_message', coalesce(caller_name, 'Your coach') || ' sent you ' || what || '.', 'messages');
    end if;
  else
    insert into public.notifications (user_id, type, message, link_tab)
    select id, 'new_message', coalesce(caller_name, 'A member') || ' sent ' || what || '.', 'coach'
    from public.users u
    where (u.roles && array['admin','staff']::text[]
       or u.id = (select trainer_id from public.users where id = caller)
       or exists (select 1 from public.coach_cover c
                  where c.covering_coach = u.id and current_date between c.starts_on and c.ends_on
                    and (c.client_id = caller or c.for_coach = (select trainer_id from public.users where id = caller))))
      and not is_muted(u.id, 'coach:' || found_thread);
  end if;
  return found_thread;
end;
$$;

revoke all on function public.send_direct_message(uuid, text, jsonb, uuid), public.send_group_message(uuid, text, jsonb, uuid),
  public.send_message(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.send_direct_message(uuid, text, jsonb, uuid), public.send_group_message(uuid, text, jsonb, uuid),
  public.send_message(uuid, text, jsonb, uuid) to authenticated;

-- ---------------- Reading one message (who may) ----------------
-- The message row when the signed-in person can see it, else nothing.
create or replace function public.bnb_chat_message(p_kind text, p_id uuid)
returns table (id uuid, sender_id uuid, body text, attachment jsonb, created_at timestamptz, conv text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := my_user_id();
begin
  if p_kind = 'coach' then
    return query select m.id, m.sender_id, m.body, m.attachment, m.created_at, 'coach:' || m.thread_id
      from public.messages m join public.message_threads t on t.id = m.thread_id
      where m.id = p_id and (t.member_id = me or (is_staff() and can_see_member(t.member_id)));
  elsif p_kind = 'dm' then
    return query select m.id, m.sender_id, m.body, m.attachment, m.created_at, 'dm:' || m.thread_id
      from public.dm_messages m join public.dm_threads t on t.id = m.thread_id
      where m.id = p_id and me in (t.user_a, t.user_b);
  elsif p_kind = 'group' then
    return query select m.id, m.sender_id, m.body, m.attachment, m.created_at, 'grp:' || m.group_id
      from public.chat_group_messages m
      where m.id = p_id and exists (select 1 from public.chat_group_members g where g.group_id = m.group_id and g.user_id = me);
  end if;
end;
$$;
revoke all on function public.bnb_chat_message(text, uuid) from public, anon, authenticated;

-- ---------------- Unsend ----------------
create or replace function public.unsend_message(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := my_user_id(); m record;
begin
  select * into m from bnb_chat_message(p_kind, p_id);
  if m.id is null or m.sender_id is distinct from me then raise exception 'That message was not found.'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'Messages can only be unsent within 15 minutes. You can still delete it for yourself.'; end if;
  if p_kind = 'coach' then update public.messages set body = '', attachment = null, deleted_at = now() where id = p_id;
  elsif p_kind = 'dm' then update public.dm_messages set body = '', attachment = null, deleted_at = now() where id = p_id;
  else update public.chat_group_messages set body = '', attachment = null, deleted_at = now() where id = p_id;
  end if;
end;
$$;

-- ---------------- Reports ----------------
create table if not exists public.message_reports (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('coach','dm','group')),
  message_id  uuid not null,
  reporter_id uuid not null references public.users(id) on delete cascade,
  sender_id   uuid references public.users(id) on delete set null,
  body        text not null default '',     -- a copy of what was reported, in case it's later unsent
  reason      text not null default '',
  status      text not null default 'open' check (status in ('open','removed','dismissed')),
  created_at  timestamptz not null default now(),
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  unique (kind, message_id, reporter_id)
);
alter table public.message_reports enable row level security;
drop policy if exists "admins read message reports" on public.message_reports;
create policy "admins read message reports" on public.message_reports for select to authenticated using (is_admin());
grant select on public.message_reports to authenticated;

create or replace function public.report_message(p_kind text, p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := my_user_id(); m record; v_name text;
begin
  select * into m from bnb_chat_message(p_kind, p_id);
  if m.id is null then raise exception 'That message was not found.'; end if;
  if m.sender_id = me then raise exception 'You can''t report your own message.'; end if;
  insert into public.message_reports (kind, message_id, reporter_id, sender_id, body, reason)
  values (p_kind, p_id, me, m.sender_id, left(coalesce(m.body, '') || case when m.attachment is not null then ' [' || coalesce(m.attachment->>'name', 'file') || ']' else '' end, 2000),
          left(trim(coalesce(p_reason, '')), 500))
  on conflict (kind, message_id, reporter_id) do nothing;
  select full_name into v_name from public.users where id = m.sender_id;
  perform bnb_notify_admins('A chat message from ' || coalesce(v_name, 'someone') || ' was reported. Review it in Admin > Chat reports.', 'chat-reports');
end;
$$;

-- An admin removes the message for everyone, or dismisses the report.
create or replace function public.resolve_message_report(p_report uuid, p_remove boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare r public.message_reports%rowtype;
begin
  if not is_admin() then raise exception 'Only an admin can review reports.'; end if;
  select * into r from public.message_reports where id = p_report for update;
  if not found then raise exception 'That report was not found.'; end if;
  if p_remove then
    if r.kind = 'coach' then update public.messages set body = '', attachment = null, deleted_at = now(), removed_by_gym = true where id = r.message_id;
    elsif r.kind = 'dm' then update public.dm_messages set body = '', attachment = null, deleted_at = now(), removed_by_gym = true where id = r.message_id;
    else update public.chat_group_messages set body = '', attachment = null, deleted_at = now(), removed_by_gym = true where id = r.message_id;
    end if;
  end if;
  -- Every report of the same message is answered together.
  update public.message_reports set status = case when p_remove then 'removed' else 'dismissed' end, reviewed_by = my_user_id(), reviewed_at = now()
  where kind = r.kind and message_id = r.message_id and status = 'open';
  insert into public.notifications (user_id, type, message, link_tab)
  select distinct reporter_id, 'security', case when p_remove then 'Thanks for your report. The gym removed that message.' else 'Thanks for your report. The gym looked at that message and left it.' end, null
  from public.message_reports where kind = r.kind and message_id = r.message_id;
end;
$$;

-- Open reports with names, for Admin > Chat reports.
create or replace function public.open_message_reports()
returns table (id uuid, kind text, message_id uuid, reporter text, sender text, sender_id uuid, body text, reason text, created_at timestamptz, reports bigint)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (r.kind, r.message_id) r.id, r.kind, r.message_id, coalesce(ru.full_name, 'Someone'), coalesce(su.full_name, 'Someone'), r.sender_id,
         r.body, r.reason, r.created_at,
         (select count(*) from public.message_reports x where x.kind = r.kind and x.message_id = r.message_id and x.status = 'open')
  from public.message_reports r
  left join public.users ru on ru.id = r.reporter_id
  left join public.users su on su.id = r.sender_id
  where is_admin() and r.status = 'open'
  order by r.kind, r.message_id, r.created_at;
$$;

-- ---------------- Search ----------------
create or replace function public.search_my_messages(p_q text)
returns table (kind text, conv_id uuid, message_id uuid, sender text, body text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := my_user_id(); q text := '%' || replace(replace(trim(coalesce(p_q, '')), '%', ''), '_', '') || '%';
begin
  if me is null or length(trim(coalesce(p_q, ''))) < 2 then return; end if;
  return query
  (select 'coach'::text, t.member_id, m.id, coalesce(u.full_name, ''), m.body, m.created_at
     from public.messages m join public.message_threads t on t.id = m.thread_id left join public.users u on u.id = m.sender_id
    where m.deleted_at is null and m.body ilike q and (t.member_id = me or (is_staff() and can_see_member(t.member_id))))
  union all
  (select 'dm'::text, case when t.user_a = me then t.user_b else t.user_a end, m.id, coalesce(u.full_name, ''), m.body, m.created_at
     from public.dm_messages m join public.dm_threads t on t.id = m.thread_id left join public.users u on u.id = m.sender_id
    where m.deleted_at is null and m.body ilike q and me in (t.user_a, t.user_b))
  union all
  (select 'group'::text, m.group_id, m.id, coalesce(u.full_name, ''), m.body, m.created_at
     from public.chat_group_messages m left join public.users u on u.id = m.sender_id
    where m.deleted_at is null and m.body ilike q
      and exists (select 1 from public.chat_group_members g where g.group_id = m.group_id and g.user_id = me))
  order by 6 desc limit 50;
end;
$$;

revoke all on function public.block_user(uuid, boolean), public.my_blocks(), public.unsend_message(text, uuid), public.report_message(text, uuid, text),
  public.resolve_message_report(uuid, boolean), public.open_message_reports(), public.search_my_messages(text) from public, anon;
grant execute on function public.block_user(uuid, boolean), public.my_blocks(), public.unsend_message(text, uuid), public.report_message(text, uuid, text),
  public.resolve_message_report(uuid, boolean), public.open_message_reports(), public.search_my_messages(text) to authenticated;
