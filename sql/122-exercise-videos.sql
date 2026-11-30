-- ============================================================
-- EXERCISE VIDEOS: coaches' demo videos in the guides, and members'
-- form-check clips for their coach.
-- Run after 121-default-notices.sql. Safe to re-run.
--
-- exercise-videos  public bucket: demo videos for exercise_guides.video_url
--                  (admins and trainers upload, replace, delete; everyone sees).
-- form-videos      private bucket: a member's clips of their own sets, in a
--                  folder named after their users.id. The member and coaches
--                  (admins, trainers) can watch; only the member uploads.
-- form_videos      one row per clip: which exercise, a note, and the coach's
--                  feedback. A new clip tells the member's coach (their PT
--                  trainers, or the admins); feedback tells the member.
-- Files are shrunk to 720p in the app before upload; 50 MB is the limit.
-- ============================================================

-- ---------- demo videos (public) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-videos', 'exercise-videos', true, 52428800, array['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "exercise videos: anyone reads" on storage.objects;
create policy "exercise videos: anyone reads" on storage.objects for select using (bucket_id = 'exercise-videos');
drop policy if exists "exercise videos: coaches upload" on storage.objects;
create policy "exercise videos: coaches upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and is_coach());
drop policy if exists "exercise videos: coaches update" on storage.objects;
create policy "exercise videos: coaches update" on storage.objects for update to authenticated
  using (bucket_id = 'exercise-videos' and is_coach());
drop policy if exists "exercise videos: coaches delete" on storage.objects;
create policy "exercise videos: coaches delete" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-videos' and is_coach());

-- ---------- form-check clips (private) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('form-videos', 'form-videos', false, 52428800, array['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "form videos: member uploads own" on storage.objects;
create policy "form videos: member uploads own" on storage.objects for insert to authenticated
  with check (bucket_id = 'form-videos' and (storage.foldername(name))[1] = my_user_id()::text);
drop policy if exists "form videos: member or coach reads" on storage.objects;
create policy "form videos: member or coach reads" on storage.objects for select to authenticated
  using (bucket_id = 'form-videos' and ((storage.foldername(name))[1] = my_user_id()::text or is_coach()));
drop policy if exists "form videos: member or admin deletes" on storage.objects;
create policy "form videos: member or admin deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'form-videos' and ((storage.foldername(name))[1] = my_user_id()::text or is_admin()));

create table if not exists public.form_videos (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null default my_user_id() references public.users(id) on delete cascade,
  exercise     text not null check (char_length(btrim(exercise)) between 1 and 160),
  path         text not null unique,
  note         text not null default '' check (char_length(note) <= 500),
  duration_s   int check (duration_s is null or duration_s between 0 and 600),
  coach_id     uuid references public.users(id) on delete set null,
  feedback     text not null default '' check (char_length(feedback) <= 1000),
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists form_videos_member on public.form_videos (member_id, created_at desc);
create index if not exists form_videos_unreviewed on public.form_videos (created_at desc) where reviewed_at is null;
alter table public.form_videos enable row level security;
grant select, insert, delete on public.form_videos to authenticated;
revoke all on public.form_videos from anon;

drop policy if exists "member or coach reads form videos" on public.form_videos;
create policy "member or coach reads form videos" on public.form_videos for select to authenticated
  using (member_id = my_user_id() or is_coach());
drop policy if exists "member adds own form videos" on public.form_videos;
create policy "member adds own form videos" on public.form_videos for insert to authenticated
  with check (member_id = my_user_id() and path like my_user_id()::text || '/%'
              and coach_id is null and feedback = '' and reviewed_at is null);
drop policy if exists "member or admin deletes form videos" on public.form_videos;
create policy "member or admin deletes form videos" on public.form_videos for delete to authenticated
  using (member_id = my_user_id() or is_admin());

-- A coach's feedback (no direct updates: this is the only way in).
create or replace function review_form_video(p_id uuid, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare v_member uuid; v_ex text; v_coach text; v_body text;
begin
  if not is_coach() then raise exception 'Only coaches can review form videos.'; end if;
  v_body := btrim(coalesce(p_feedback, ''));
  if char_length(v_body) not between 1 and 1000 then raise exception 'Write some feedback (up to 1000 letters).'; end if;
  update public.form_videos set coach_id = my_user_id(), feedback = v_body, reviewed_at = now()
    where id = p_id returning member_id, exercise into v_member, v_ex;
  if v_member is null then raise exception 'Form video not found.'; end if;
  select nullif(split_part(btrim(full_name), ' ', 1), '') into v_coach from public.users where id = my_user_id();
  if char_length(v_body) > 120 then v_body := left(v_body, 117) || '…'; end if;
  insert into public.notifications (user_id, type, message, link_tab)
  values (v_member, 'form_video_feedback', coalesce('Coach ' || v_coach, 'Your coach') || ' on your ' || v_ex || ': ' || v_body, 'form_videos');
end; $$;
revoke execute on function review_form_video(uuid, text) from public, anon;
grant execute on function review_form_video(uuid, text) to authenticated;

-- A new clip: tell the member's PT trainers, or the admins when there are none.
create or replace function notify_form_video()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select coalesce(nullif(btrim(full_name), ''), 'A member') into v_name from public.users where id = new.member_id;
  insert into public.notifications (user_id, type, message, link_tab)
  select t.id, 'form_video', v_name || ' sent a form check: ' || new.exercise, 'form_videos'
  from (
    select distinct trainer_id as id from public.pt_bookings where user_id = new.member_id and status = 'confirmed' and trainer_id is not null
    union
    select u.id from public.users u where 'admin' = any(u.roles)
      and not exists (select 1 from public.pt_bookings b where b.user_id = new.member_id and b.status = 'confirmed' and b.trainer_id is not null)
  ) t where t.id <> new.member_id;
  return new;
end; $$;
revoke execute on function notify_form_video() from public, anon, authenticated;
drop trigger if exists form_video_notify on public.form_videos;
create trigger form_video_notify after insert on public.form_videos for each row execute function notify_form_video();

-- Check:
--   select id, public, file_size_limit from storage.buckets where id in ('exercise-videos','form-videos');  -- 2 rows
--   select polname from pg_policy where polrelid = 'public.form_videos'::regclass;                       -- 3 rows
