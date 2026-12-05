-- ============================================================
-- 148: APP GROWTH — invites, quiet members, plans and renewals.
-- Run after 147. Safe to re-run.
--
-- 1. Admin/front desk: who has the app (and notifications), and a log
--    of WhatsApp invites sent from the app (app_invites).
-- 2. Coaches: members they look after who haven't trained in N days,
--    and a friendly nudge (a notification, so it's also pushed),
--    at most one per member every 2 days (coach_nudges).
-- 3. Membership plans with prices (membership_plans): members see the
--    active ones; admins edit them.
-- 4. Renewing from the app: request_renewal(plan) makes (or reuses) an
--    unpaid membership invoice for that plan; the member pays it with
--    the usual M-Pesa claim. When an invoice with a plan is paid in
--    full (any route: M-Pesa claim or the front desk), the member's plan,
--    status and end date follow (trigger on payments).
-- ============================================================

-- ---------- 1. app usage + invites ----------

create table if not exists public.app_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  sent_by uuid references public.users(id) on delete set null,
  sent_at timestamptz not null default now()
);
create index if not exists app_invites_user on public.app_invites (user_id, sent_at desc);
alter table public.app_invites enable row level security;
-- No policies: only the functions below touch it.

create or replace function admin_app_usage()
returns table(user_id uuid, full_name text, email text, phone text, mstatus text,
              app_phones integer, app_last_used timestamptz, web_push integer,
              last_trained date, last_invited timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (is_admin() or is_front_office()) then raise exception 'Only the front desk or an admin can see this.'; end if;
  return query
  select u.id, u.full_name, u.email, u.phone, u.mstatus,
         (select count(*)::integer from app_push_tokens t where t.user_id = u.id),
         (select max(coalesce(t.last_used, t.created_at)) from app_push_tokens t where t.user_id = u.id),
         (select count(*)::integer from push_subscriptions s where s.user_id = u.id),
         greatest((select max(h.date_iso) from mls_history h where h.member_id = u.id),
                  (select max(c.date) from checkins c where c.user_id = u.id)),
         (select max(i.sent_at) from app_invites i where i.user_id = u.id)
  from users u
  where u.archived_at is null and 'member' = any(u.roles)
  order by u.full_name;
end;
$$;

create or replace function record_app_invite(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (is_admin() or is_front_office()) then raise exception 'Only the front desk or an admin can send invites.'; end if;
  insert into app_invites (user_id, sent_by) values (p_user, my_user_id());
end;
$$;

-- ---------- 2. quiet members + coach nudges ----------

create table if not exists public.coach_nudges (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.users(id) on delete cascade,
  coach_id uuid references public.users(id) on delete set null,
  sent_at timestamptz not null default now()
);
create index if not exists coach_nudges_member on public.coach_nudges (member_id, sent_at desc);
alter table public.coach_nudges enable row level security;

create or replace function coach_quiet_members(p_days integer default 7)
returns table(user_id uuid, full_name text, phone text, last_trained date, days_away integer, last_nudged timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if not is_staff() then raise exception 'Only staff can see this.'; end if;
  p_days := least(greatest(coalesce(p_days, 7), 1), 90);
  return query
  select q.id, q.full_name, q.phone, q.last, (v_today - q.last)::integer, q.nudged
  from (
    select u.id, u.full_name, u.phone,
           greatest((select max(h.date_iso) from mls_history h where h.member_id = u.id),
                    (select max(c.date) from checkins c where c.user_id = u.id)) as last,
           (select max(n.sent_at) from coach_nudges n where n.member_id = u.id) as nudged,
           u.created_at
    from users u
    where u.archived_at is null and 'member' = any(u.roles)
      and not (u.roles && array['staff', 'trainer', 'admin', 'kiosk']::text[])
      and coalesce(u.mstatus, 'active') in ('active', 'overdue', 'pending')
      and is_coach_for(u.id)
  ) q
  -- Never trained counts too, once they've been a member for p_days.
  where coalesce(q.last, q.created_at::date) <= v_today - p_days
  order by q.last nulls first;
end;
$$;

create or replace function nudge_member(p_member uuid, p_message text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg text := left(trim(coalesce(p_message, '')), 300);
begin
  if not (is_staff() and is_coach_for(p_member)) then raise exception 'You can only nudge members you look after.'; end if;
  if v_msg = '' then raise exception 'Write a short message.'; end if;
  if exists (select 1 from coach_nudges where member_id = p_member and sent_at > now() - interval '2 days') then
    raise exception 'They had a nudge in the last 2 days. Give them a moment.';
  end if;
  insert into coach_nudges (member_id, coach_id) values (p_member, my_user_id());
  insert into notifications (user_id, type, message, link_tab, ref)
  values (p_member, 'coach_nudge', v_msg, 'workout', 'coach_nudge');
end;
$$;

-- ---------- 3. membership plans ----------

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric not null check (price >= 0),
  days integer not null check (days between 1 and 1100),
  description text not null default '',
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.membership_plans enable row level security;
drop policy if exists "anyone reads active plans" on public.membership_plans;
create policy "anyone reads active plans" on public.membership_plans for select using (active or is_staff());
drop policy if exists "admins manage plans" on public.membership_plans;
create policy "admins manage plans" on public.membership_plans for all using (is_admin()) with check (is_admin());

-- ---------- 4. renewals ----------

alter table public.invoices add column if not exists plan_id uuid references public.membership_plans(id) on delete set null;
alter table public.invoices add column if not exists renewal_applied_at timestamptz;

create or replace function request_renewal(p_plan uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := my_user_id();
  v_plan membership_plans;
  v_id uuid;
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if caller is null then raise exception 'Not signed in.'; end if;
  select * into v_plan from membership_plans where id = p_plan and active;
  if not found then raise exception 'That plan isn''t available.'; end if;
  -- One open renewal at a time: the same plan gives back the same invoice; another plan replaces it.
  select i.id into v_id from invoices i
   where i.user_id = caller and i.plan_id is not null and i.renewal_applied_at is null and not coalesce(i.voided, false)
     and not exists (select 1 from payments p where p.invoice_id = i.id)
   order by i.created_at desc limit 1;
  if v_id is not null then
    if (select plan_id from invoices where id = v_id) = p_plan then return v_id; end if;
    update invoices set voided = true, notes = coalesce(notes, '') || ' (replaced by another plan)' where id = v_id;
  end if;
  insert into invoices (user_id, amount, type, issued_date, due_date, notes, status, plan_id)
  values (caller, v_plan.price, 'membership', v_today, v_today + 7, 'Renewal: ' || v_plan.name, 'unpaid', v_plan.id)
  returning id into v_id;
  perform set_config('bnb.system_write', 'on', true);
  update users u set balance = (
    select coalesce(sum(greatest(i.amount - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id), 0), 0)), 0)
    from invoices i where i.user_id = caller and not coalesce(i.voided, false)
  ) where u.id = caller;
  perform set_config('bnb.system_write', 'off', true);
  return v_id;
end;
$$;

-- When a plan's invoice is paid in full: the plan starts (or extends from the current end date).
create or replace function apply_paid_renewal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv invoices;
  v_plan membership_plans;
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  select * into v_inv from invoices where id = new.invoice_id for update;
  if not found or v_inv.plan_id is null or v_inv.renewal_applied_at is not null or coalesce(v_inv.voided, false) then return new; end if;
  if v_inv.amount - coalesce((select sum(p.amount) from payments p where p.invoice_id = v_inv.id), 0) > 0.005 then return new; end if;
  select * into v_plan from membership_plans where id = v_inv.plan_id;
  if not found then return new; end if;
  update invoices set renewal_applied_at = now(), status = 'paid' where id = v_inv.id;
  perform set_config('bnb.system_write', 'on', true);
  update users set plan = v_plan.name, mstatus = 'active',
         contract_end = greatest(coalesce(contract_end, v_today), v_today) + v_plan.days
   where id = v_inv.user_id;
  perform set_config('bnb.system_write', 'off', true);
  insert into notifications (user_id, type, message, link_tab, ref)
  values (v_inv.user_id, 'billing', 'Thank you! ' || v_plan.name || ' is paid. Your membership runs until '
          || to_char((select contract_end from users where id = v_inv.user_id), 'FMDD Mon YYYY') || '.', 'billing', 'renewal');
  return new;
end;
$$;
drop trigger if exists trg_apply_paid_renewal on public.payments;
create trigger trg_apply_paid_renewal after insert on public.payments
  for each row when (new.invoice_id is not null) execute function apply_paid_renewal();

-- ---------- grants ----------
revoke execute on function admin_app_usage() from public, anon;
revoke execute on function record_app_invite(uuid) from public, anon;
revoke execute on function coach_quiet_members(integer) from public, anon;
revoke execute on function nudge_member(uuid, text) from public, anon;
revoke execute on function request_renewal(uuid) from public, anon;
revoke execute on function apply_paid_renewal() from public, anon, authenticated;
grant execute on function admin_app_usage() to authenticated;
grant execute on function record_app_invite(uuid) to authenticated;
grant execute on function coach_quiet_members(integer) to authenticated;
grant execute on function nudge_member(uuid, text) to authenticated;
grant execute on function request_renewal(uuid) to authenticated;
