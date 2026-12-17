-- 162 · Trainer specialisations and qualifications (Dec 2026, from the ChatGPT Android fork)
-- Two optional public fields on trainer listings. Applicants fill them on the
-- website's "Apply as an independent trainer" form; the admin review list and the
-- public cards show them; the Android app (12.8) shows them once this has run.
-- Insert-only, like the rest of the listing: to change them, withdraw and reapply.
-- Safe to run more than once.
begin;
alter table public.provider_directory
 add column if not exists qualifications text not null default '' check (length(qualifications) <= 450),
 add column if not exists specialisations text not null default '' check (length(specialisations) <= 250);
grant select(qualifications,specialisations) on public.provider_directory to anon,authenticated;
grant insert(qualifications,specialisations) on public.provider_directory to authenticated;
-- No update privilege for applicants. Existing approval policies remain in force.
commit;
