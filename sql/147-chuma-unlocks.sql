-- =========================================================================
-- 147: Cham-Chuma unlock codes made on the website (Admin > Cham-Chuma).
-- The chuma-unlock Edge Function signs each code and records it here, so a
-- code can be found and sent again and you can see who unlocked which phone
-- until when. Admins only. The signing key is never in the database: it's the
-- function's CHUMA_UNLOCK_KEY secret. Safe to run again.
-- =========================================================================
create table if not exists public.chuma_unlocks (
  id uuid primary key default gen_random_uuid(),
  device text not null check (device ~ '^[0-9A-Z]{8}$'),
  days int not null check (days between 1 and 3660),
  starts date not null,
  ends date not null,
  code text not null check (char_length(code) <= 200),
  client text check (char_length(client) <= 120),
  made_by uuid references public.users(id) on delete set null default my_user_id(),
  made_at timestamptz not null default now()
);
create index if not exists chuma_unlocks_device on public.chuma_unlocks (device, made_at desc);
alter table public.chuma_unlocks enable row level security;
drop policy if exists "admins read chuma unlocks" on public.chuma_unlocks;
create policy "admins read chuma unlocks" on public.chuma_unlocks for select to authenticated using (is_admin());
drop policy if exists "admins add chuma unlocks" on public.chuma_unlocks;
create policy "admins add chuma unlocks" on public.chuma_unlocks for insert to authenticated with check (is_admin());
revoke all on public.chuma_unlocks from anon;
grant select, insert on public.chuma_unlocks to authenticated;
