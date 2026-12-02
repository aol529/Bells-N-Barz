-- =========================================================================
-- 146: fixes from the 2 December 2026 security review.
--   1. Form-check videos: only the member, their own coach and admins can
--      watch them or reply (before: any coach). Matches who is told about a
--      new clip (sql/122).
--   2. Functions only meant for signed-in people can no longer be called
--      by signed-out visitors. They already refused them (no account found);
--      this closes the door instead. Functions the access rules use, and the
--      public ones (shop, classes, password help, feature switches), stay.
--   3. Small helper functions get a fixed search path.
-- Safe to run again.
-- =========================================================================

-- ---------- 1. form videos ----------
drop policy if exists "member or coach reads form videos" on public.form_videos;
drop policy if exists "member or their coach reads form videos" on public.form_videos;
create policy "member or their coach reads form videos" on public.form_videos for select
  using (member_id = my_user_id() or is_coach_for(member_id));

drop policy if exists "form videos: member or coach reads" on storage.objects;
drop policy if exists "form videos: member or their coach reads" on storage.objects;
create policy "form videos: member or their coach reads" on storage.objects for select
  using (bucket_id = 'form-videos' and (
    (storage.foldername(name))[1] = my_user_id()::text
    or case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then is_coach_for(((storage.foldername(name))[1])::uuid) else is_admin() end));

create or replace function review_form_video(p_id uuid, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare v_member uuid; v_ex text; v_coach text; v_body text;
begin
  select member_id into v_member from public.form_videos where id = p_id;
  if v_member is null then raise exception 'Form video not found.'; end if;
  if not is_coach() or not is_coach_for(v_member) then raise exception 'Only this member''s coach can reply to their form video.'; end if;
  v_body := btrim(coalesce(p_feedback, ''));
  if char_length(v_body) not between 1 and 1000 then raise exception 'Write some feedback (up to 1000 letters).'; end if;
  update public.form_videos set coach_id = my_user_id(), feedback = v_body, reviewed_at = now()
    where id = p_id returning exercise into v_ex;
  select nullif(split_part(btrim(full_name), ' ', 1), '') into v_coach from public.users where id = my_user_id();
  if char_length(v_body) > 120 then v_body := left(v_body, 117) || '…'; end if;
  insert into public.notifications (user_id, type, message, link_tab)
  values (v_member, 'form_video_feedback', coalesce('Coach ' || v_coach, 'Your coach') || ' on your ' || v_ex || ': ' || v_body, 'form_videos');
end; $$;
revoke execute on function review_form_video(uuid, text) from public, anon;
grant execute on function review_form_video(uuid, text) to authenticated;

-- ---------- 2. signed-in only ----------
do $$
declare f text;
begin
  foreach f in array array[
    'accountability_connect(uuid, uuid, text)', 'accountability_group_feed(uuid, text)', 'accountability_leave(uuid)',
    'accountability_my_groups()', 'accountability_respond(uuid, boolean)', 'accountability_search_members(text)',
    'add_chat_group_members(uuid, uuid[])', 'chat_group_member_list(uuid)', 'chat_group_valid_people(uuid[])',
    'create_chat_group(text, uuid[])', 'leave_chat_group(uuid)', 'rename_chat_group(uuid, text)',
    'mark_chat_group_read(uuid)', 'mark_dm_thread_read(uuid)', 'mark_message_thread_read(uuid)',
    'my_chat_groups()', 'my_dm_threads()', 'message_attachment_ok(jsonb)',
    'toggle_dm_reaction(uuid, text)', 'toggle_group_reaction(uuid, text)', 'toggle_message_reaction(uuid, text)',
    'place_shop_order(uuid, integer, uuid, text, text, uuid, boolean)',
    'preview_notice_audience(text, integer)', 'send_notice_now(uuid)']
  loop
    if to_regprocedure('public.' || f) is not null then
      execute format('revoke execute on function public.%s from public, anon', f);
      execute format('grant execute on function public.%s to authenticated, service_role', f);
    end if;
  end loop;
end $$;

-- ---------- 3. fixed search path ----------
do $$
declare f text;
begin
  foreach f in array array[
    'bnb_contract_guard()', 'bnb_money(numeric)', 'bnb_phone_key(text)', 'bnb_plate(text)', 'bnb_request_ip()',
    'bnb_when(date, time without time zone)', 'gym_local_now()', 'meal_plan_shopping_touch()', 'meal_plan_touch_updated_at()',
    'orders_paid_at()', 'reaction_emoji_allowed(text)', 'recurring_slots(text)', 'scheduled_notices_touch()',
    'screening_before_write()', 'wall_name(text)', 'wall_week_start()', 'wallpaper_refs(jsonb)']
  loop
    if to_regprocedure('public.' || f) is not null then
      execute format('alter function public.%s set search_path = public', f);
    end if;
  end loop;
end $$;
