-- =========================================================================
-- 126: app-wide settings the website and the Android app read at start.
--   currency             'USD' until sql/127 switches every amount to
--                        Kenyan shillings, then 'KES'. The website
--                        (js/bells-n-barz-currency.js) and the app (Pay.kt)
--                        show amounts as stored when it's 'KES', and only
--                        convert from dollars while it's 'USD'.
--   min_android_version  app versionCode below which the app asks to be
--                        updated before going on (so a change like the
--                        currency switch can't be misread by an old app).
-- Anyone can read these (they're needed before signing in); only admins
-- change them.
-- =========================================================================

create table if not exists public.app_config (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;

drop policy if exists app_config_read on public.app_config;
create policy app_config_read on public.app_config for select to anon, authenticated using (true);
drop policy if exists app_config_admin on public.app_config;
create policy app_config_admin on public.app_config for all to authenticated using (is_admin()) with check (is_admin());

grant select on public.app_config to anon, authenticated;
grant insert, update, delete on public.app_config to authenticated;

insert into public.app_config (key, value) values
  ('currency', 'USD'),
  ('min_android_version', '0')
on conflict (key) do nothing;
