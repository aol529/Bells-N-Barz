-- Apply once after 155. Reset public visibility to private so each user can opt in.
begin;
alter table public.member_prefs alter column hide_from_feed set default true,
 alter column hide_from_leaderboard set default true;
update public.member_prefs set hide_from_feed=true,hide_from_leaderboard=true
 where not hide_from_feed or not hide_from_leaderboard;
-- Keep the installed functions, including their membership guards. Fail closed on schema drift.
do $$
declare f regprocedure; src text; revised text;
begin
 foreach f in array array['public.leaderboard(date,date,text,integer)'::regprocedure,
 'public.workout_feed(timestamptz,integer)'::regprocedure,
 'public.toggle_workout_kudos(uuid)'::regprocedure] loop
   src:=pg_get_functiondef(f);
   revised:=replace(src,'from member_prefs p where p.member_id = u.id), false)','from member_prefs p where p.member_id = u.id), true)');
   if revised=src then raise exception 'Review existing visibility logic for %',f; end if;
   execute revised;
 end loop;
end $$;
create table public.training_links(
 id uuid primary key default gen_random_uuid(),
 host uuid not null references public.users(id) on delete cascade,
 partner uuid references public.users(id) on delete cascade,
 accepted boolean not null default false,
 expires timestamptz not null default now()+interval '24 hours',
 check(host<>partner)
);
create unique index training_pair on public.training_links(least(host,partner),greatest(host,partner)) where partner is not null;
create unique index one_training_invite on public.training_links(host) where partner is null;
create table public.circle_notes(
 id uuid primary key default gen_random_uuid(),
 author uuid not null references public.users(id) on delete cascade,
 link uuid references public.training_links(id) on delete cascade,
 coach uuid references public.users(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 600),
 reply text check(length(trim(reply)) between 1 and 600),
 created timestamptz not null default now(),
 check((link is null)<>(coach is null))
);
alter table public.training_links enable row level security;
alter table public.circle_notes enable row level security;
revoke all on public.training_links,public.circle_notes from public,anon,authenticated;

create function public.my_circle() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=public.my_user_id();
begin
 if u is null then raise exception 'Sign in required';end if;
 perform public.bnb_require_membership();
 return jsonb_build_object(
 'links',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'host',l.host=u,'accepted',l.accepted,
 'claimed',l.partner is not null,'name',split_part(trim(p.full_name),' ',1),'expires',l.expires))
 from public.training_links l left join public.users p on p.id=case when l.host=u then l.partner else l.host end
 where u in (l.host,l.partner) and (l.partner is not null or l.expires>now())),'[]'::jsonb),
 'notes',coalesce((select jsonb_agg(x.payload order by x.created desc) from (
 select n.created,jsonb_build_object('id',n.id,'mine',n.author=u,'trainer',n.coach is not null,
 'name',split_part(trim(p.full_name),' ',1),'body',n.body,'reply',n.reply,'created',n.created) payload
 from public.circle_notes n join public.users a on a.id=n.author
 left join public.training_links l on l.id=n.link
 join public.users p on p.id=case when n.author<>u then n.author when n.coach is not null then n.coach
 when l.host=u then l.partner else l.host end
 where (l.accepted and u in (l.host,l.partner)) or (n.coach is not null and
 (n.author=u or (n.coach=u and a.trainer_id=u and public.is_staff())))
 order by n.created desc limit 100) x),'[]'::jsonb));
end;$$;

create function public.circle_action(op text,target uuid default null,content text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=public.my_user_id();
begin
 if u is null then return false; end if;
 if op='remove' then
   delete from public.training_links where id=target and u in (host,partner);
   return found;
 elsif op='delete' then
   delete from public.circle_notes where id=target and author=u;
   return found;
 end if;
 perform public.bnb_require_membership();
 if op='invite' then
   delete from public.training_links where host=u and partner is null;
   insert into public.training_links(host) values(u);
 elsif op='join' then
   update public.training_links set partner=u where id=target and partner is null and host<>u and expires>now();
 elsif op='accept' then
   update public.training_links set accepted=true where id=target and host=u and partner is not null and not accepted;
 elsif op='partner' then
   insert into public.circle_notes(author,link,body)
   select u,id,content from public.training_links where id=target and accepted and u in (host,partner);
 elsif op='coach' then
   insert into public.circle_notes(author,coach,body)
   select u,c.id,content from public.users m join public.users c on c.id=m.trainer_id
   where m.id=u and c.id=target and c.id<>u and c.archived_at is null and c.status<>'suspended'
   and c.roles && array['trainer','admin','staff']::text[];
 elsif op='reply' then
   update public.circle_notes n set reply=content where n.id=target and n.reply is null and n.author<>u and
   ((n.coach=u and public.is_staff() and exists(select 1 from public.users a where a.id=n.author and a.trainer_id=u))
   or exists(select 1 from public.training_links l where l.id=n.link and l.accepted and u in (l.host,l.partner)));
 else return false;end if;
 return found;
exception when unique_violation then return false;
end;$$;
revoke all on function public.my_circle(),public.circle_action(text,uuid,text) from public,anon;
grant execute on function public.my_circle(),public.circle_action(text,uuid,text) to authenticated;
create function public.circle_private_defaults() returns boolean language sql immutable as $$ select true; $$;
revoke all on function public.circle_private_defaults() from public,anon;
grant execute on function public.circle_private_defaults() to authenticated;
create table public.challenge_entries(
 member uuid not null references public.users(id) on delete cascade,
 challenge uuid not null references public.challenges(id) on delete cascade,
 primary key(member,challenge)
);
alter table public.challenge_entries enable row level security;
revoke all on public.challenge_entries from public,anon,authenticated;
-- "target" below is the argument; challenges also has a target column, so it is written function.target.
create function public.challenge_choices() returns uuid[] language sql stable security definer set search_path='' as $$
 select array(select challenge from public.challenge_entries where member=public.my_user_id())
$$;
create function public.choose_challenge(target uuid,participate boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.my_user_id();
begin
 if u is null then return false; end if;
 if participate then
   insert into public.challenge_entries(member,challenge)
   select u,c.id from public.challenges c where c.id=choose_challenge.target and c.ends_on>=(now() at time zone 'Africa/Nairobi')::date
   on conflict do nothing;
 else delete from public.challenge_entries where member=u and challenge=choose_challenge.target;
 end if;
 return found;
end;$$;
create function public.challenge_board(target uuid)
returns table(place integer,display_name text,total integer,is_me boolean)
language sql stable security definer set search_path='' as $$
 with contest as (
  select metric,starts_on,least(ends_on,(now() at time zone 'Africa/Nairobi')::date) cutoff
  from public.challenges where id=challenge_board.target and public.my_user_id() is not null
 ), counts as (
  select u.id,u.full_name,case c.metric
   when 'checkins' then (select count(*) from public.checkins x where x.user_id=u.id and x.date between c.starts_on and c.cutoff)
   when 'sessions' then (select count(distinct x.date_iso) from public.mls_history x where x.member_id=u.id and x.date_iso between c.starts_on and c.cutoff)
   else (select coalesce(sum(x.delta),0) from public.points_ledger x where x.user_id=u.id and x.delta>0 and (x.created_at at time zone 'Africa/Nairobi')::date between c.starts_on and c.cutoff)
  end::integer n
  from public.challenge_entries e join public.users u on u.id=e.member cross join contest c
  where e.challenge=challenge_board.target and u.status<>'suspended' and u.archived_at is null and 'member'=any(u.roles)
    and not (u.roles && array['admin','trainer','staff']::text[])
    and exists(select 1 from public.member_prefs p where p.member_id=u.id and not p.hide_from_leaderboard)
 ), ranked as (select *,rank() over(order by n desc)::integer r from counts where n>0)
 select r,split_part(trim(full_name),' ',1),n,id=public.my_user_id() from ranked
 where r<=10 or id=public.my_user_id() order by r,full_name;
$$;
revoke all on function public.challenge_choices(),public.choose_challenge(uuid,boolean),public.challenge_board(uuid) from public,anon;
grant execute on function public.challenge_choices(),public.choose_challenge(uuid,boolean),public.challenge_board(uuid) to authenticated;

commit;
