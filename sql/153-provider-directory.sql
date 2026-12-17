-- Apply after the existing gym migrations. Only explicit public listing fields.
begin;
create table public.provider_directory (
 id uuid primary key default gen_random_uuid(),
 applicant uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('trainer','gym')),
 title text not null check(length(trim(title)) between 2 and 80),
 area text not null check(length(trim(area)) between 2 and 80),
 services text not null check(length(trim(services)) between 5 and 450),
 rates text not null default '' check(length(rates)<=100),
 phone text not null check(phone ~ '^[+]?[0-9]{7,15}$'),
 consent boolean not null check(consent),
 status text not null default 'pending' check(status in ('pending','approved','declined')),
 created_at timestamptz not null default now(),
 unique(applicant,kind)
);
alter table public.provider_directory enable row level security;
revoke all on public.provider_directory from public,anon,authenticated;
grant select(id,kind,title,area,services,rates,phone,status,created_at) on public.provider_directory to anon,authenticated;
grant insert(kind,title,area,services,rates,phone,consent), update(status),delete on public.provider_directory to authenticated;
create policy public_cards on public.provider_directory for select to anon, authenticated using(status='approved');
create policy self_or_review on public.provider_directory for select to authenticated using(applicant=auth.uid() or public.is_admin());
create policy apply on public.provider_directory for insert to authenticated with check(applicant=auth.uid() and status='pending' and consent);
create policy moderate on public.provider_directory for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy withdraw on public.provider_directory for delete to authenticated using(applicant=auth.uid());
create function public.my_provider_cards() returns table(id uuid,kind text,title text,status text)
 language sql stable security definer set search_path='' as $$
 select d.id,d.kind,d.title,d.status from public.provider_directory d where d.applicant=auth.uid();
$$;
revoke all on function public.my_provider_cards() from public,anon;
grant execute on function public.my_provider_cards() to authenticated;
commit;
