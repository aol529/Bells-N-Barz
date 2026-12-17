-- Run after 153. Times are fixed half-hour slots. Only the RPCs access private bookings.
begin;
alter table public.provider_directory
 add column experience text not null default 'All levels' check(experience in ('All levels','Beginner','Intermediate','Advanced')),
 add column fee_kes integer check(fee_kes between 0 and 1000000);
grant select(experience,fee_kes) on public.provider_directory to anon,authenticated;
grant insert(experience,fee_kes) on public.provider_directory to authenticated;

create table public.trainer_times(
 id uuid primary key default gen_random_uuid(),
 trainer uuid not null references public.provider_directory(id) on delete cascade,
 starts timestamptz not null check(extract(epoch from starts)%1800=0),
 format text not null check(format in ('Online','In person')),
 client uuid references auth.users(id) on delete cascade,
 callback text check(callback ~ '^[+]?[0-9]{7,15}$'),
 stars integer check(stars between 1 and 5),
 unique(trainer,starts),unique(client,starts)
);
alter table public.trainer_times enable row level security;
revoke all on public.trainer_times from public,anon,authenticated;

create function public.trainer_catalogue() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(d.id,jsonb_build_object(
 'experience',d.experience,'fee_kes',d.fee_kes,
 'rating',(select round(avg(t.stars),1) from public.trainer_times t where t.trainer=d.id),
 'votes',(select count(t.stars) from public.trainer_times t where t.trainer=d.id),
 'slots',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'starts',t.starts,'format',t.format) order by t.starts),'[]'::jsonb)
 from public.trainer_times t where t.trainer=d.id and t.starts>now() and t.client is null)
 )),'{}'::jsonb) from public.provider_directory d where d.status='approved' and d.kind='trainer';
$$;
create function public.my_consultations() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'starts',t.starts,'format',t.format,'title',d.title,
 'owner',d.applicant=auth.uid(),'booked',t.client is not null,'contact',case when d.applicant=auth.uid() then t.callback else d.phone end,
 'stars',case when t.client=auth.uid() then t.stars end,'fee',d.fee_kes,'ended',t.starts+interval '30 minutes'<=now(),'future',t.starts>now()) order by t.starts),'[]'::jsonb)
 from public.trainer_times t join public.provider_directory d on d.id=t.trainer
 where (t.client=auth.uid() or d.applicant=auth.uid()) and (t.client is not null or t.starts>now());
$$;
create function public.consultation_action(action text,target uuid,at_time timestamptz default null,mode text default null,phone_number text default null,score integer default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ts timestamptz;
begin
 if u is null then return false; end if;
 if action='offer' then
   ts:=at_time;
 else
   select starts into ts from public.trainer_times where id=target;
 end if;
 if ts is null then return false; end if;
 perform pg_advisory_xact_lock(extract(epoch from ts)::bigint);
 if action in ('offer','book') and exists(
   select 1 from public.trainer_times t join public.provider_directory p on p.id=t.trainer
   where t.starts=ts and (t.client=u or p.applicant=u)) then return false; end if;
 if action='offer' then
   insert into public.trainer_times(trainer,starts,format)
   select id,ts,mode from public.provider_directory where id=target and applicant=u and kind='trainer'
   and status='approved' and fee_kes is not null and ts>now() and ts<now()+interval '90 days' on conflict do nothing;
 elsif action='book' then
   update public.trainer_times t set client=u,callback=phone_number from public.provider_directory p
   where t.id=target and t.trainer=p.id and p.status='approved' and p.applicant<>u and t.client is null
   and t.starts>now() and phone_number is not null;
 elsif action='cancel' then
   update public.trainer_times set client=null,callback=null where id=target and client=u and starts>now();
 elsif action='remove' then
   delete from public.trainer_times t using public.provider_directory p where t.id=target and t.trainer=p.id
   and p.applicant=u and t.client is null;
 elsif action='rate' then
   update public.trainer_times set stars=score where id=target and client=u and stars is null and score is not null
   and starts+interval '30 minutes'<=now();
 else return false;
 end if;
 return found;
end;$$;
revoke all on function public.my_consultations(),public.consultation_action(text,uuid,timestamptz,text,text,integer) from public,anon;
grant execute on function public.my_consultations(),public.consultation_action(text,uuid,timestamptz,text,text,integer) to authenticated;
grant execute on function public.trainer_catalogue() to anon,authenticated;
create function public.keep_booked_trainer() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.trainer_times where trainer=old.id and client is not null and starts+interval '30 minutes'>now())
 and exists(select 1 from auth.users where id=old.applicant) then raise exception 'Upcoming bookings remain'; end if;
 return old;
end;$$;
create trigger keep_booked_trainer before delete on public.provider_directory for each row execute function public.keep_booked_trainer();
commit;
