-- =========================================================================
-- 143: voice notes in chat. Audio recordings go in the message-files
-- bucket like photos (recorded in the browser as WebM/Opus or MP4, in the
-- Android app as MP4/AAC), up to the same 10 MB; alerts say "sent a voice
-- note". Run after 142.
-- =========================================================================

update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct t) from unnest(coalesce(allowed_mime_types, '{}') ||
    array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac','audio/x-m4a','audio/m4a','audio/3gpp','audio/wav']) t)
where id = 'message-files';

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
                 when p_attachment->>'type' like 'image/%' then 'a photo'
                 when p_attachment->>'type' like 'audio/%' then 'a voice note' else 'a file' end;
    insert into public.notifications (user_id, type, message, link_tab)
    values (p_recipient_id, 'new_direct_message', coalesce(caller_name, 'Someone') || ' sent you ' || what || '.', 'inbox');
  end if;
  return found_thread;
end;
$$;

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
               when p_attachment->>'type' like 'image/%' then 'a photo'
               when p_attachment->>'type' like 'audio/%' then 'a voice note' else 'a file' end;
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
               when p_attachment->>'type' like 'image/%' then 'a photo'
               when p_attachment->>'type' like 'audio/%' then 'a voice note' else 'a file' end;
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
