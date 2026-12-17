-- Apply after 156. Use the existing renewal and M-Pesa confirmation flows.
begin;
grant select on public.membership_plans to anon,authenticated;
grant insert,update on public.membership_plans to authenticated;
-- RLS in 148 controls public visibility and admin writes.
create function public.market_renewal(plan uuid, expected numeric, duration integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=public.my_user_id(); active_invoice uuid;
begin
 if u is null then raise exception 'Sign in to choose a membership.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('market-renewal:'||u::text,0));
 perform 1 from public.membership_plans m where m.id=plan and m.active and m.price>0
 and m.price=expected and m.days=duration for share;
 if not found then raise exception 'Plan changed. Refresh and check the price and duration.'; end if;
 select i.id into active_invoice from public.invoices i
 where i.user_id=u and i.plan_id is not null and i.renewal_applied_at is null and not coalesce(i.voided,false)
 and i.amount>coalesce((select sum(p.amount) from public.payments p where p.invoice_id=i.id),0)+0.005
 order by i.created_at desc limit 1 for update;
 if active_invoice is not null then raise exception 'An invoice is already open. Refresh memberships to review it.'; end if;
 return public.request_renewal(plan);
end $$;
create function public.market_invoices() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'title',i.notes,'day',i.issued_date,'amount',i.amount,'activated',i.renewal_applied_at is not null,
  'balance',greatest(0,i.amount-coalesce((select sum(p.amount) from public.payments p where p.invoice_id=i.id),0)),
  'review',exists(select 1 from public.mpesa_claims c where c.invoice_id=i.id and c.status='pending')
 ) order by i.created_at desc),'[]'::jsonb)
 from public.invoices i where i.user_id=public.my_user_id() and i.plan_id is not null and not coalesce(i.voided,false);
$$;
revoke all on function public.market_renewal(uuid,numeric,integer),public.market_invoices() from public,anon;
grant execute on function public.market_renewal(uuid,numeric,integer),public.market_invoices() to authenticated;
commit;
