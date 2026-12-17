-- Apply after 154. A booking is a request until the listed gym accepts.
begin;
alter table public.provider_directory
 add column equipment text check(length(equipment)<=400),
 add column facilities text check(length(facilities)<=400),
 add column hours text check(length(hours)<=250),
 add column roster text check(length(roster)<=350),
 add column photos text check(length(photos)<=1800),
 add column lat double precision check(lat between -90 and 90),
 add column lng double precision check(lng between -180 and 180),
 add column day_fee integer check(day_fee between 0 and 1000000),
 add column trial_fee integer check(trial_fee between 0 and 1000000),
 add column month_fee integer check(month_fee between 0 and 1000000),
 add constraint gym_coordinates check((lat is null)=(lng is null));
grant select(equipment,facilities,hours,roster,photos,lat,lng,day_fee,trial_fee,month_fee) on public.provider_directory to anon,authenticated;
grant insert(equipment,facilities,hours,roster,photos,lat,lng,day_fee,trial_fee,month_fee) on public.provider_directory to authenticated;

create table public.gym_visits(
 id uuid primary key default gen_random_uuid(),
 gym uuid not null references public.provider_directory(id) on delete cascade,
 visitor uuid not null references auth.users(id) on delete cascade,
 visit_day date not null, product text not null check(product in ('day','trial','month')),
 amount integer not null, callback text not null check(callback ~ '^[+]?[0-9]{7,15}$'),
 state text not null default 'requested' check(state in ('requested','confirmed','declined','cancelled','attended')),
 stars integer check(stars between 1 and 5)
);
create unique index gym_active_visit on public.gym_visits(gym,visitor,visit_day,product)
 where state in ('requested','confirmed','attended');
alter table public.gym_visits enable row level security;
revoke all on public.gym_visits from public,anon,authenticated;
create function public.gym_scores() returns table(gym_id uuid,rating numeric,votes bigint)
language sql stable security definer set search_path='' as $$
 select v.gym,round(avg(v.stars),1),count(distinct v.visitor) from public.gym_visits v
 join public.provider_directory d on d.id=v.gym where d.status='approved' and v.stars is not null group by v.gym;
$$;
create unique index gym_one_rating on public.gym_visits(gym,visitor) where stars is not null;
create function public.my_gym_visits() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'title',d.title,'owner',d.applicant=auth.uid(),
 'contact',case when d.applicant=auth.uid() then v.callback else d.phone end,
 'day',v.visit_day,'product',v.product,'amount',v.amount,'state',v.state,
 'rated',case when v.visitor=auth.uid() then exists(select 1 from public.gym_visits x where x.gym=v.gym and x.visitor=v.visitor and x.stars is not null) end)
 order by v.visit_day desc),'[]'::jsonb)
 from public.gym_visits v join public.provider_directory d on d.id=v.gym
 where v.visitor=auth.uid() or d.applicant=auth.uid();
$$;
create function public.gym_visit_action(op text,target uuid,visit_date date default null,offer text default null,callback_number text default null,score integer default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); today date:=(now() at time zone 'Africa/Nairobi')::date; fee integer;
begin
 if u is null then return false; end if;
 if op='request' then
   if visit_date is null or visit_date not between today and today+90 then return false; end if;
   select case offer when 'day' then day_fee when 'trial' then trial_fee when 'month' then month_fee end
   into fee from public.provider_directory where id=target and kind='gym' and status='approved' and applicant<>u for share;
   if fee is null then return false; end if;
   insert into public.gym_visits(gym,visitor,visit_day,product,callback,amount)
   values(target,u,visit_date,offer,callback_number,fee) on conflict do nothing;
 elsif op='cancel' then
   update public.gym_visits set state='cancelled' where id=target and visitor=u and state in ('requested','confirmed') and visit_day>=today;
 elsif op in ('confirm','decline','attend') then
   update public.gym_visits v set state=case op when 'confirm' then 'confirmed' when 'decline' then 'declined' else 'attended' end
   from public.provider_directory d where v.id=target and v.gym=d.id and d.applicant=u and (
    (op='confirm' and d.status='approved' and v.state='requested' and v.visit_day>=today) or
    (op='decline' and v.state='requested') or (op='attend' and v.state='confirmed' and v.visit_day<=today));
 elsif op='rate' then
   update public.gym_visits set stars=score where id=target and visitor=u and state='attended' and stars is null and score between 1 and 5;
 else return false;
 end if;
 return found;
exception when unique_violation then return false;
end;$$;
revoke all on function public.my_gym_visits(),public.gym_visit_action(text,uuid,date,text,text,integer) from public,anon;
grant execute on function public.my_gym_visits(),public.gym_visit_action(text,uuid,date,text,text,integer) to authenticated;
grant execute on function public.gym_scores() to anon,authenticated;
create function public.keep_active_gym() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.gym_visits where gym=old.id and state in ('requested','confirmed') and visit_day>=(now() at time zone 'Africa/Nairobi')::date)
 and exists(select 1 from auth.users where id=old.applicant) then raise exception 'Active visits remain'; end if;
 return old;
end;$$;
create trigger keep_active_gym before delete on public.provider_directory for each row execute function public.keep_active_gym();
commit;
