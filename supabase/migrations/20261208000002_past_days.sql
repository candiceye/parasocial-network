-- Any of the last 7 days can be checked off late for BUX, and a check on any of them can be taken back:
-- the BUX it paid comes back out. Older days stay closed.
begin;

create or replace function public.log_habit_on(habit uuid, on_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); balance int; pay int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if on_day is null or on_day > t or on_day < t - 7 then raise exception 'Only the last 7 days can be checked off.'; end if;
  if on_day = t then return public.log_habit(habit, null::text); end if;
  perform id from public.profiles where id = uid for no key update;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid and h.starts_on <= on_day and (h.ends_on is null or h.ends_on > on_day)) then
    raise exception 'That habit was not active that day.';
  end if;
  if exists (select 1 from public.habit_logs where habit_id = habit and day = on_day) then
    return jsonb_build_object('changed', false, 'ward', null);
  end if;
  balance := public.pn_total_dollars(uid);
  pay := case when (select count(*) from public.habit_logs where user_id = uid and day = on_day and bux > 0) >= 5 then 0 else 1 end;
  insert into public.habit_logs (habit_id, user_id, day, improves, bux) values (habit, uid, on_day, null, pay);
  return jsonb_build_object('changed', true, 'ward', null, 'improved', null, 'dollars_before', balance, 'dollars', balance + pay, 'capped', pay = 0);
end $$;

CREATE OR REPLACE FUNCTION public.undo_habit(habit uuid, on_day date DEFAULT NULL::date, request_id uuid DEFAULT gen_random_uuid(), expected_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid(); t date := public.pn_today(); d date := coalesce(on_day, public.pn_today());
  l public.habit_logs; a public.assignments; s public.ward_state; gid uuid; pname text; plook jsonb;
  receipt public.undo_receipts; result jsonb; rewarded_towns uuid[];
  nc int; nf int; ns boolean; money_before int; clean_before int; fed_before int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform p.id from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing undo request ID.'; end if;
  select * into receipt from public.undo_receipts r where r.user_id = uid and r.request_id = undo_habit.request_id;
  if found then
    if receipt.habit_id <> habit or receipt.day <> d then raise exception 'Undo request ID already used.'; end if;
    return receipt.result;
  end if;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid) then raise exception 'That habit is not yours.'; end if;
  if d > t or d < t - 7 then raise exception 'Only the last 7 days can be undone.'; end if;
  select * into l from public.habit_logs hl where hl.habit_id = habit and hl.user_id = uid and hl.day = d for update;
  if not found then
    result := jsonb_build_object('changed', false);
    insert into public.undo_receipts values (uid, request_id, habit, d, result);
    return result;
  end if;
  if expected_created_at is not null and l.created_at <> expected_created_at then
    raise exception 'This habit changed. Refresh and try again.';
  end if;

  money_before := public.pn_total_dollars(uid);
  if l.improves is not null then
    select g.* into a from public.assignments g
      join public.profiles p on p.id = uid and p.group_id = g.group_id
      where g.caretaker_id = uid and g.week_start = public.pn_week_start(d) and g.starts_on <= d;
    if a.ward_id is not null then
      s := public.pn_catch_up(a.group_id, a.week_start, a.ward_id, t);
      if s is not null then
        clean_before := s.clean; fed_before := s.fed;
        select u.new_clean, u.new_fed, u.new_splatted into nc, nf, ns from public.pn_after_undo(s.clean, s.fed, s.splatted, l.improves) u;
        update public.ward_state w set clean = nc, fed = nf, splatted = ns
         where w.group_id = a.group_id and w.week_start = a.week_start and w.ward_id = a.ward_id;
      end if;
    end if;
  end if;

  select array_agg(r.group_id) into rewarded_towns from public.town_habit_rewards r
   where r.user_id=uid and r.habit_id=habit and r.day=d and r.checked_at=l.created_at;
  perform public.pn_wallet_undo(uid,habit,d,l.created_at);
  perform set_config('pn.undo', habit::text || ':' || d::text, true);
  delete from public.habit_logs hl where hl.habit_id = habit and hl.day = d;
  perform set_config('pn.undo', '', true);
  -- Keep the legacy ledger auditable. Wallet changes above are authoritative
  -- and debit exactly the wallets that originally received this check.
  insert into public.bux_ledger (user_id, delta, reason, habit_id, day) values (uid, case when l.bux = 0 then 0 else l.bux - 1 end, 'undo', habit, d);

  -- History keeps the original check and adds the undo. The check's key is freed so a re-check can log again.
  update public.town_history set source_key = source_key || ':undone:' || gen_random_uuid()::text
   where kind = 'task' and source_id = habit and source_key = d::text;
  select p.display_name, p.look into pname, plook from public.profiles p where p.id = uid;
  insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
    select rewarded_town, 'undo', habit, d::text || ':undo:' || gen_random_uuid()::text, pname, plook, 'undo', now()
    from unnest(rewarded_towns) rewarded_town where rewarded_town is not null;

  result := jsonb_build_object('changed', true, 'improved', l.improves, 'bux_refunded', l.bux,
    'clean_before', clean_before, 'clean', nc, 'fed_before', fed_before, 'fed', nf,
    'dollars_before', money_before, 'dollars', public.pn_total_dollars(uid));
  insert into public.undo_receipts values (uid, request_id, habit, d, result);
  return result;
end $function$;

commit;
