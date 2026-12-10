-- BUX are earned in a town only once it has started. Waiting room checks and
-- check-ins pay nothing there, so everyone begins level: an empty wallet plus
-- the first day's 1 BUX check-in.
begin;

create or replace function public.pn_wallet_habit_earned() returns trigger
language plpgsql security definer set search_path='' as $$
declare m record; awarded boolean:=false;
begin
 if new.bux = 0 then return null; end if;   -- unpaid check: no reward to record or take back
 for m in select tm.group_id, g.started_on is not null as started from public.town_memberships tm
   join public.groups g on g.id=tm.group_id where tm.user_id=new.user_id order by tm.group_id loop
  awarded:=true;                             -- in a town, so nothing is held for a future first town
  if m.started then
   perform public.pn_wallet_change(new.user_id,m.group_id,new.bux,'habit');
   insert into public.town_habit_rewards values(new.user_id,new.habit_id,new.day,new.created_at,m.group_id);
  end if;
 end loop;
 if not awarded then
  perform public.pn_wallet_change(new.user_id,null,new.bux,'habit');
  insert into public.town_habit_rewards values(new.user_id,new.habit_id,new.day,new.created_at,null);
 end if;
 return null;
end $$;

create or replace function public.daily_check_in(expected_user uuid, expected_day date, request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.daily_check_in_receipts; result jsonb; m record; awarded boolean:=false;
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
  for m in select tm.group_id, g.started_on is not null as started from public.town_memberships tm
    join public.groups g on g.id=tm.group_id where tm.user_id=uid order by tm.group_id loop
    awarded:=true;
    -- A town that starts later today pays this check-in at Start (pn_town_started).
    if m.started then perform public.pn_wallet_change(uid,m.group_id,1,'daily_check_in'); end if;
  end loop;
  if not awarded then perform public.pn_wallet_change(uid,null,1,'daily_check_in'); end if;
  insert into public.bux_ledger(user_id,day,delta,reason) values(uid,expected_day,1,'daily_check_in');
  result:=jsonb_build_object('user_id',uid,'day',expected_day,'awarded',true,'status','awarded','dollars',public.pn_total_dollars(uid));
  insert into public.daily_check_in_receipts values(uid,expected_day,request_id,result);
  return result;
end $$;

-- At Start every wallet in the town is emptied, then anyone who already
-- checked in today gets that day's 1 BUX. Everyone else gets it when they open
-- the app, so the whole town has exactly 1 BUX on day one.
create function public.pn_town_started() returns trigger
language plpgsql security definer set search_path='' as $$
declare w public.town_wallets; today date:=public.pn_today(); gift int;
begin
 for w in select * from public.town_wallets where group_id=new.id order by user_id for update loop
  gift := case when exists(select 1 from public.daily_check_in_receipts c where c.user_id=w.user_id and c.day=today) then 1 else 0 end;
  if w.balance<>gift or w.food<>0 or w.soap<>0 or w.tomatoes<>0 or w.signs<>0 then
   perform public.pn_wallet_change(w.user_id,new.id,gift-w.balance,'town_start',-w.food,-w.soap,-w.tomatoes,-w.signs);
  end if;
 end loop;
 delete from public.staff_inventory where group_id=new.id;
 return null;
end $$;
revoke all on function public.pn_town_started() from public,anon,authenticated;
create trigger pn_town_started after update of started_on on public.groups
 for each row when (old.started_on is null and new.started_on is not null) execute function public.pn_town_started();

commit;
