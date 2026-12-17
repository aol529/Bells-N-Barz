-- Apply after 157. This ledger records amounts only. It cannot initiate transfers.
begin;
create table public.trainer_ledger (
 id uuid primary key default gen_random_uuid(),
 trainer uuid not null references public.users(id),
 recorded_by uuid not null references public.users(id),
 entry_day date not null,
 kind text not null check(kind in ('earned','paid')),
 amount_kes numeric(12,2) not null check(amount_kes>0 and amount_kes<10000000000),
 reference text not null check(length(trim(reference)) between 2 and 90),
 recorded_at timestamptz not null default now(),
 voided_by uuid references public.users(id),voided_at timestamptz,
 unique(trainer,reference)
);
alter table public.trainer_ledger enable row level security;
revoke all on public.trainer_ledger from public,anon,authenticated;

create function public.trainer_statement(person uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=public.my_user_id();
begin
 if caller is null or person is null or not (public.is_admin() or
 (caller=person and exists(select 1 from public.users where id=caller and 'trainer'=any(roles)
 and status<>'suspended' and archived_at is null))) then raise exception 'Statement unavailable';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'day',entry_day,'kind',kind,
 'amount',amount_kes,'reference',reference,'voided',voided_at is not null)
 order by entry_day desc,recorded_at desc),'[]'::jsonb) from public.trainer_ledger where trainer=person);
end $$;

create function public.record_trainer_entry(person uuid,work_day date,category text,kes numeric,ref text)
returns boolean language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.my_user_id();
begin
 if caller is null or not public.is_admin() then return false;end if;
 if work_day is null or work_day>(now() at time zone 'Africa/Nairobi')::date or kes<>round(kes,2) then return false; end if;
 insert into public.trainer_ledger(trainer,recorded_by,entry_day,kind,amount_kes,reference)
 select id,caller,work_day,category,kes,trim(ref) from public.users
 where id=person and 'trainer'=any(roles) and archived_at is null
 on conflict(trainer,reference) do nothing;
 return found;
end $$;

create function public.void_trainer_entry(entry uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if public.my_user_id() is null or not public.is_admin() then return false;end if;
 update public.trainer_ledger set voided_by=public.my_user_id(),voided_at=now() where id=entry and voided_at is null;
 return found;
end $$;
revoke all on function public.trainer_statement(uuid),public.record_trainer_entry(uuid,date,text,numeric,text),public.void_trainer_entry(uuid) from public,anon;
grant execute on function public.trainer_statement(uuid),public.record_trainer_entry(uuid,date,text,numeric,text),public.void_trainer_entry(uuid) to authenticated;
commit;
