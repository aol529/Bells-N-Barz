-- =========================================================================
-- 140: two-step sign-in (an authenticator app's 6-digit code, Supabase
-- Auth MFA / TOTP).
--
-- Anyone can turn it on in My profile. Once they have, a session signed in
-- with only the password (aal1) counts as signed OUT to the database until
-- the code is entered (aal2): every "who's asking" helper below says so,
-- so a stolen password alone can't read or change their data, and a staff
-- or admin account can't use its powers.
--
-- Lost phone: an admin turns it off for that person (admin_reset_two_step)
-- in Admin > Users, after checking it's really them.
--
-- In the dashboard: Authentication > Multi-Factor: "TOTP" must be enabled
-- (it is by default).
-- =========================================================================

-- True unless the person has two-step on and this session hasn't had the code.
create or replace function public.bnb_aal_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
grant execute on function public.bnb_aal_ok() to anon, authenticated;

create or replace function public.my_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$ select id from public.users where auth_id = auth.uid() and bnb_aal_ok(); $$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['admin']::text[]) and bnb_aal_ok(); $$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['admin','trainer','staff']::text[]) and bnb_aal_ok(); $$;

create or replace function public.is_front_office()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['admin','staff']::text[]) and bnb_aal_ok(); $$;

create or replace function public.is_coach()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['admin','trainer']::text[]) and bnb_aal_ok(); $$;

create or replace function public.is_kiosk()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['kiosk','admin','trainer','staff']::text[]
                 and status <> 'suspended' and archived_at is null) and bnb_aal_ok();
$$;

create or replace function public.is_wall_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from public.users where auth_id = auth.uid() and roles && array['admin', 'trainer']::text[]) and bnb_aal_ok(); $$;

-- The member's own row needs the code too.
drop policy if exists "members can read own row" on public.users;
create policy "members can read own row" on public.users for select using (auth_id = auth.uid() and bnb_aal_ok());
drop policy if exists "members can update own row" on public.users;
create policy "members can update own row" on public.users for update using (auth_id = auth.uid() and bnb_aal_ok());

-- Two coach rules read the sign-in directly; they use is_coach() now.
drop policy if exists "coaches manage exercise guides" on public.exercise_guides;
create policy "coaches manage exercise guides" on public.exercise_guides for all to authenticated using (is_coach()) with check (is_coach());
drop policy if exists "exercise images: coaches upload" on storage.objects;
create policy "exercise images: coaches upload" on storage.objects for insert to authenticated with check (bucket_id = 'exercise-images' and is_coach());

-- Lost phone: an admin switches two-step off for one person.
create or replace function public.admin_reset_two_step(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_auth uuid; n integer;
begin
  if not is_admin() then raise exception 'Only an admin can turn off someone''s two-step sign-in.'; end if;
  select auth_id into v_auth from public.users where id = p_user;
  if v_auth is null then raise exception 'That member has no sign-in.'; end if;
  delete from auth.mfa_factors where user_id = v_auth;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.notifications (user_id, type, message, link_tab)
    values (p_user, 'security', 'The gym turned off two-step sign-in on your account, as you asked. Turn it on again in My profile with your new phone.', null);
  end if;
  return n;
end;
$$;
revoke all on function public.admin_reset_two_step(uuid) from public, anon;
grant execute on function public.admin_reset_two_step(uuid) to authenticated;

-- Whether a member has two-step on (for staff in Admin > Users).
create or replace function public.two_step_members()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select u.id from public.users u where is_front_office()
    and exists (select 1 from auth.mfa_factors f where f.user_id = u.auth_id and f.status = 'verified');
$$;
revoke all on function public.two_step_members() from public, anon;
grant execute on function public.two_step_members() to authenticated;
