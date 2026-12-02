-- =========================================================================
-- 141: the door kiosk's login can never have two-step sign-in. The kiosk
-- screen has no way to type a code, so with it on the door would stop
-- working (sql/140 treats a password-only session as signed out).
--   * Adding an authenticator to an account with the kiosk role is
--     refused by the database itself.
--   * Giving the kiosk role to an account that already has two-step on
--     removes it.
-- =========================================================================

create or replace function public.no_two_step_for_kiosk()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.users where auth_id = new.user_id and roles && array['kiosk']::text[]) then
    raise exception 'The door kiosk login can''t have two-step sign-in: the kiosk screen has no way to enter a code.';
  end if;
  return new;
end;
$$;
drop trigger if exists no_two_step_for_kiosk on auth.mfa_factors;
create trigger no_two_step_for_kiosk before insert on auth.mfa_factors for each row execute function public.no_two_step_for_kiosk();

create or replace function public.kiosk_drops_two_step()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.roles, '{}') @> array['kiosk']::text[] and not (coalesce(old.roles, '{}') @> array['kiosk']::text[])
     and new.auth_id is not null then
    delete from auth.mfa_factors where user_id = new.auth_id;
  end if;
  return new;
end;
$$;
drop trigger if exists kiosk_drops_two_step on public.users;
create trigger kiosk_drops_two_step after update of roles on public.users for each row execute function public.kiosk_drops_two_step();

-- Any kiosk login that has it on already loses it now.
delete from auth.mfa_factors f using public.users u where u.auth_id = f.user_id and u.roles && array['kiosk']::text[];
