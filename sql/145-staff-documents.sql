-- =========================================================================
-- 145: staff documents. Admin > Documents keeps private write-ups (security
-- reviews, plans, agreements) in the database instead of the public code
-- repository. Admins only: no other account can read, add or change them.
-- Bodies are Markdown, up to about 200 000 characters each.
-- =========================================================================
create table if not exists public.staff_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 200000),
  created_by uuid references public.users(id) on delete set null default my_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.staff_documents enable row level security;
drop policy if exists "admins manage staff documents" on public.staff_documents;
create policy "admins manage staff documents" on public.staff_documents for all to authenticated
  using (is_admin()) with check (is_admin());
revoke all on public.staff_documents from anon;
grant select, insert, update, delete on public.staff_documents to authenticated;

create or replace function public.staff_documents_touch()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists staff_documents_touch on public.staff_documents;
create trigger staff_documents_touch before update on public.staff_documents for each row execute function public.staff_documents_touch();
