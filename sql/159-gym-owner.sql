-- Apply after 158. One gym per installation, like billing.
begin;
create table public.gym_costs(
 id uuid primary key default gen_random_uuid(),
 spent date not null check(spent <= (now() at time zone 'Africa/Nairobi')::date),
 category text not null check(category in ('Rent','Payroll','Utilities','Maintenance','Supplies','Other')),
 reference text unique not null check(length(trim(reference)) between 2 and 80),
 usd numeric(12,2) not null check(usd>0 and usd<10000000000),
 author uuid not null default public.my_user_id() references public.users(id),
 voided boolean not null default false
);
create table public.gym_assets(
 id uuid primary key default gen_random_uuid(),
 tag text unique not null check(length(trim(tag)) between 1 and 40),
 label text not null check(length(trim(label)) between 1 and 100),
 state text not null check(state in ('Available','Service','Out of order','Retired')),
 due date, notes text not null default '' check(length(notes)<=300)
);
alter table public.gym_costs enable row level security;
alter table public.gym_assets enable row level security;
revoke all on public.gym_costs,public.gym_assets from anon,authenticated,public;
grant select,insert(spent,category,reference,usd),update(voided) on public.gym_costs to authenticated;
grant select,insert(tag,label,state,due,notes),update(label,state,due,notes) on public.gym_assets to authenticated;
create policy owner_cost_read on public.gym_costs for select to authenticated using(public.is_admin());
create policy owner_cost_add on public.gym_costs for insert to authenticated with check(public.is_admin() and author=public.my_user_id());
create policy owner_cost_void on public.gym_costs for update to authenticated using(public.is_admin() and not voided) with check(public.is_admin() and voided);
create policy owner_assets on public.gym_assets for all to authenticated using(public.is_admin()) with check(public.is_admin());

create function public.gym_overview(first_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare stop_day date:=first_day+interval '1 month';
begin
 if public.is_admin() is not true or public.my_user_id() is null or first_day is null or extract(day from first_day)<>1 then raise exception 'Unavailable'; end if;
 return jsonb_build_object(
 'received',(select coalesce(sum(amount),0) from public.payments where date>=first_day and date<stop_day),
 'visits',(select count(*) from public.checkins where date>=first_day and date<stop_day),
 'visitors',(select count(distinct user_id) from public.checkins where date>=first_day and date<stop_day),
 'costs',(select coalesce(jsonb_agg(to_jsonb(c) order by spent desc,reference),'[]'::jsonb) from public.gym_costs c where spent>=first_day and spent<stop_day),
 'assets',(select coalesce(jsonb_agg(to_jsonb(a) order by due,tag),'[]'::jsonb) from public.gym_assets a));
end $$;
revoke execute on function public.gym_overview(date) from public,anon;
grant execute on function public.gym_overview(date) to authenticated;
commit;
