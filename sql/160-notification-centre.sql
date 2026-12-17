-- After 159. Requires pg_cron. No immediate broadcast.
begin;
create table public.member_alerts(
 user_id uuid primary key references public.users(id) on delete cascade,
 weekdays int[] not null default '{}' check(weekdays <@ array[1,2,3,4,5,6,7]),
 at_hour int not null default 7 check(at_hour between 0 and 23),
 milestones boolean not null default false,
 renewals boolean not null default false
);
alter table public.member_alerts enable row level security;
revoke all on public.member_alerts from public,anon,authenticated;
grant select,insert,update on public.member_alerts to authenticated;
create policy my_alerts on public.member_alerts for all to authenticated
 using(user_id=public.my_user_id()) with check(user_id=public.my_user_id());

create table public.alert_dispatch(
 recipient uuid references public.users(id) on delete cascade,
 kind text, occurrence text, primary key(recipient,kind,occurrence)
);
alter table public.alert_dispatch enable row level security;
revoke all on public.alert_dispatch from public,anon,authenticated;

create function public.run_member_alerts() returns void language plpgsql security definer set search_path='' as $$
declare t timestamp:=now() at time zone 'Africa/Nairobi'; d date:=t::date;
begin
 with audience as (
   select a.*,u.contract_end,u.mstatus from public.member_alerts a join public.users u on u.id=a.user_id
   where u.archived_at is null and u.status<>'suspended' and 'member'=any(u.roles)
 ), due as (
   select user_id,'workout_reminder' kind,d::text occurrence,'Ready for your workout? Open your training log to start.' body,'session' dest
   from audience a where extract(isodow from t)::int=any(a.weekdays) and extract(hour from t)=at_hour
   and not exists(select from public.mls_history h where h.member_id=a.user_id and h.date_iso=d and h.finished_at is not null)
   union all
   select user_id,'membership_renewal',contract_end::text||'/'||(contract_end-d)::text,
    'Your membership ends on '||contract_end::text||'. Review your plan and renewal status.','profile'
   from audience where renewals and mstatus='active' and contract_end-d in (7,1,0) and extract(hour from t)>=8
   union all
   select a.user_id,'workout_milestone',n::text,'You have finished workouts on '||n::text||' training days. See your records.','profile'
   from audience a cross join lateral (
     select count(distinct h.date_iso) n from public.mls_history h
     where h.member_id=a.user_id and h.finished_at is not null and h.date_iso<=d
   ) x where a.milestones and (n in (1,5,10) or (n>0 and n%25=0))
   and exists(select from public.mls_history h where h.member_id=a.user_id and h.date_iso=d and h.finished_at is not null)
 ), sent as (
   insert into public.alert_dispatch select user_id,kind,occurrence from due on conflict do nothing returning *
 )
 insert into public.notifications(user_id,type,message,link_tab)
 select user_id,kind,body,dest from due join sent using(kind,occurrence) where recipient=user_id;
end $$;
revoke all on function public.run_member_alerts() from public,anon,authenticated;
select cron.schedule('bnb-member-alerts','*/15 * * * *','select public.run_member_alerts()');

create function public.gym_announcement(body text, request_id uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare n int; sender uuid:=public.my_user_id();
begin
 if public.is_admin() is not true or sender is null or request_id is null or body is null or length(trim(body)) not between 1 and 500 then raise exception 'Unavailable';end if;
 insert into public.alert_dispatch values(sender,'announcement',request_id::text) on conflict do nothing;
 if not found then return -1;end if;
 insert into public.notifications(user_id,type,message)
 select id,'gym_announcement',trim(body) from public.users
 where 'member'=any(roles) and status<>'suspended' and archived_at is null;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.gym_announcement(text,uuid) from public,anon;
grant execute on function public.gym_announcement(text,uuid) to authenticated;
commit;
