begin;
create table public.calendar_plans(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id) on delete cascade,
 day date not null, starts time not null,
 minutes int not null check(minutes between 5 and 480),
 title text not null check(length(trim(title)) between 1 and 80),
 kind text not null check(kind in ('workout','recovery')),
 done boolean not null default false
);
create index calendar_member_day on public.calendar_plans(user_id,day);
alter table public.calendar_plans enable row level security;
revoke all on public.calendar_plans from public,anon,authenticated;
grant select,insert,update,delete on public.calendar_plans to authenticated;
create policy own_calendar on public.calendar_plans for all to authenticated
 using(user_id=public.my_user_id()) with check(user_id=public.my_user_id());

-- Each weekly slot goes through the existing booking rules in one transaction.
create function public.weekly_pt(slot_ids uuid[],details text) returns integer
language plpgsql security invoker set search_path='' as $$
declare who uuid:=public.my_user_id(); first_slot public.slots%rowtype;
 s public.slots%rowtype; credits_left int; n int:=0; sid uuid;
begin
 if who is null or coalesce(cardinality(slot_ids),0) not between 2 and 8 then raise exception 'Select 2 to 8 weeks.';end if;
 foreach sid in array slot_ids loop
   select * into s from public.slots where id=sid;
   if not found or s.status is distinct from 'open' then raise exception 'A slot is unavailable. No sessions booked.';end if;
   if n=0 then first_slot:=s;
   elsif s.trainer_id<>first_slot.trainer_id or s.date<>first_slot.date+7*n or s.start_time<>first_slot.start_time or s.duration is distinct from first_slot.duration then
     raise exception 'Choose matching weekly times with one trainer.';
   end if;
   credits_left:=public.book_pt_slot(sid,who,details);
   n:=n+1;
 end loop;
 return credits_left;
end $$;
revoke all on function public.weekly_pt(uuid[],text) from public,anon;
grant execute on function public.weekly_pt(uuid[],text) to authenticated;
commit;
