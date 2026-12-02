-- =========================================================================
-- 139: the member profile.
--   * Profile photos: a public "avatars" bucket, each person's own folder
--     (avatars/<user id>/…). A member's users.avatar can only be set to a
--     photo in their own folder (or cleared), so nobody can point theirs
--     at someone else's picture or an outside link.
--   * users.ec_relation: who the emergency contact is (partner, parent…).
--   * Changing the sign-in email: once the new address is confirmed, the
--     profile's email follows it.
--   * export_my_data(): everything the gym holds about the person, as one
--     JSON file (Data Protection Act, 2019, right of access). Security
--     secrets (door code secret, PIN hash, push tokens) are left out;
--     staff-only notes are left out (see below).
-- =========================================================================

-- ---------------- Profile photos ----------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars upload own" on storage.objects;
create policy "avatars upload own" on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = my_user_id()::text
);
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete to authenticated using (
  bucket_id = 'avatars' and ((storage.foldername(name))[1] = my_user_id()::text or is_front_office())
);

create or replace function public.users_check_avatar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_prefix text;
begin
  if new.avatar is not distinct from old.avatar or is_front_office() or current_setting('bnb.system_write', true) = 'on' then
    return new;
  end if;
  if coalesce(new.avatar, '') = '' then return new; end if;
  v_prefix := (select value from public.app_config where key = 'supabase_url') || '/storage/v1/object/public/avatars/' || new.id::text || '/';
  if left(new.avatar, length(v_prefix)) <> v_prefix then
    raise exception 'Upload your photo from your profile.';
  end if;
  return new;
end;
$$;
drop trigger if exists users_check_avatar on public.users;
create trigger users_check_avatar before update of avatar on public.users for each row execute function public.users_check_avatar();

-- ---------------- Emergency contact ----------------
alter table public.users add column if not exists ec_relation text;

-- ---------------- Email follows the sign-in email ----------------
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    perform set_config('bnb.system_write', 'on', true);
    update public.users set email = lower(new.email) where auth_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists sync_profile_email on auth.users;
create trigger sync_profile_email after update of email on auth.users for each row execute function public.sync_profile_email();

-- ---------------- Download my data ----------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := my_user_id();
  out jsonb;
  t record;
  rows jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  -- The profile, without staff-only notes and flags.
  select to_jsonb(u) - 'internal_notes' - 'flag' - 'lead_source' - 'temp_password' - 'comp'
    into out from public.users u where u.id = me;
  out := jsonb_build_object('exported_at', now(), 'profile', out);
  for t in
    select * from (values
      ('checkins','user_id'), ('points_ledger','user_id'), ('bookings','user_id'), ('pt_bookings','user_id'), ('pt_waitlist','user_id'),
      ('invoices','user_id'), ('payments','user_id'), ('orders','user_id'), ('checkouts','user_id'), ('mpesa_claims','user_id'),
      ('shop_terms_acceptances','user_id'), ('membership_freezes','member_id'), ('member_prefs','member_id'), ('member_vehicles','member_id'),
      ('parking_sessions','member_id'), ('assessments','user_id'), ('screenings','member_id'), ('body_measurements','user_id'),
      ('weight_log','user_id'), ('blood_pressure_log','user_id'), ('heart_rate_log','user_id'), ('spo2_log','user_id'), ('step_log','user_id'),
      ('nutrition_goals','user_id'), ('nutrition_log','user_id'), ('fasting_log','user_id'), ('fasting_settings','user_id'), ('period_log','user_id'),
      ('meal_plans','member_id'), ('meal_plan_intake','member_id'), ('meal_plan_checkins','member_id'), ('meal_plan_shopping','member_id'),
      ('diet_trials','member_id'), ('progress_photos','member_id'), ('form_videos','member_id'), ('mls_history','member_id'),
      ('workout_comments','member_id'), ('coach_ratings','client_id'), ('wall_posts','member_id'), ('wall_likes','member_id'),
      ('accountability_group_members','user_id'), ('message_threads','member_id'), ('messages','sender_id'), ('dm_messages','sender_id'),
      ('chat_group_messages','sender_id'), ('notifications','user_id'), ('seller_applications','user_id'), ('retailer_members','user_id')
    ) as x(tbl, col)
  loop
    if to_regclass('public.' || t.tbl) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]''::jsonb) from public.%I r where r.%I = $1', t.tbl, t.col) into rows using me;
      if jsonb_array_length(rows) > 0 then out := out || jsonb_build_object(t.tbl, rows); end if;
    end if;
  end loop;
  return out;
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
