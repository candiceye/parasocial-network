-- An app-entry reward, independent of habits, town membership and the weekly ring.
-- No backfill: existing balances, purchases and History are untouched.
alter table public.bux_ledger drop constraint bux_ledger_reason_check;
alter table public.bux_ledger add constraint bux_ledger_reason_check
  check(reason in ('undo','billboard','care','daily_check_in'));
create unique index bux_ledger_daily_check_in on public.bux_ledger(user_id,day)
  where reason='daily_check_in';

create table public.daily_check_in_receipts (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  request_id uuid not null,
  result jsonb not null,
  primary key(user_id,day),
  unique(user_id,request_id)
);
alter table public.daily_check_in_receipts enable row level security;
revoke all on public.daily_check_in_receipts from public,anon,authenticated;
grant all on public.daily_check_in_receipts to service_role;

create function public.daily_check_in(expected_user uuid, expected_day date, request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.daily_check_in_receipts; result jsonb; balance int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- Prevent an in-flight client operation from following a switch of accounts.
  if expected_user is distinct from uid then raise exception 'Your account changed.'; end if;
  if expected_day is null or request_id is null then raise exception 'Missing check-in day or request ID.'; end if;
  -- The same lock as habit earnings, undo, care, signs and tomato purchases.
  perform id from public.profiles where id=uid for no key update;
  if not found then raise exception 'Your profile is missing.'; end if;
  select * into r from public.daily_check_in_receipts c
    where c.user_id=uid and c.request_id=daily_check_in.request_id;
  if found then
    if r.day<>expected_day then raise exception 'Check-in request ID already used.'; end if;
    return r.result; -- A lost response can be recovered even after 3am.
  end if;
  -- Never translate an old, uncommitted request into a claim for the new day.
  if expected_day<>public.pn_today() then
    return jsonb_build_object('user_id',uid,'day',expected_day,'awarded',false,'status','stale');
  end if;
  if exists(select 1 from public.daily_check_in_receipts c where c.user_id=uid and c.day=expected_day) then
    return jsonb_build_object('user_id',uid,'day',expected_day,'awarded',false,'status','already_claimed');
  end if;
  balance:=public.pn_total_dollars(uid);
  insert into public.bux_ledger(user_id,day,delta,reason) values(uid,expected_day,1,'daily_check_in');
  result:=jsonb_build_object('user_id',uid,'day',expected_day,'awarded',true,'status','awarded','dollars',balance+1);
  insert into public.daily_check_in_receipts values(uid,expected_day,request_id,result);
  return result;
end $$;
revoke execute on function public.daily_check_in(uuid,date,uuid) from public,anon;
grant execute on function public.daily_check_in(uuid,date,uuid) to authenticated;
