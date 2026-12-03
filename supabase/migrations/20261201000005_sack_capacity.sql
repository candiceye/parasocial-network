-- One item per sack slot, with 20 slots across all item types.
-- Existing stock is preserved. Capacity only blocks new purchases, never use or replay.
begin;

create function public.pn_sack_count(owner_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(quantity) from public.care_inventory where user_id=owner_id),0)
    + coalesce((select quantity from public.sign_inventory where user_id=owner_id),0)
    + public.pn_tomatoes(owner_id)::bigint;
$$;

create function public.pn_require_sack_space(owner_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- All spending/use paths take this same account lock. Different item types
  -- cannot both take the last free slot. The following statement sees the latest
  -- committed stock after waiting for a concurrent purchase to finish.
  perform id from public.profiles where id=owner_id for no key update;
  if public.pn_sack_count(owner_id) >= 20 then
    raise exception 'Your sack is full. Use an item to make room.';
  end if;
end $$;

revoke execute on function public.pn_sack_count(uuid), public.pn_require_sack_space(uuid)
  from public, anon, authenticated;

create or replace function public.pn_care_action(item text, target_id uuid, expected_week date, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; locked_gid uuid; wk date; t date:=public.pn_today();
  r public.care_receipts; s public.ward_state; a public.assignments;
  balance int; remaining int; result jsonb; meter text;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if request_id is null then raise exception 'Missing care request ID.'; end if;
  if item is null or item not in ('food','soap') then raise exception 'Choose Food or Soap.'; end if;
  -- Week rollover locks group before profiles. Use the same order.
  select group_id into locked_gid from public.profiles where id=uid;
  if target_id is not null then perform id from public.groups where id=locked_gid for update; end if;
  select group_id into gid from public.profiles where id=uid for no key update;
  select * into r from public.care_receipts c where c.user_id=uid and c.request_id=pn_care_action.request_id;
  if found then
    if r.item<>item or r.target_id is distinct from target_id or r.expected_week is distinct from expected_week then
      raise exception 'Care request ID already used.';
    end if;
    return r.result;
  end if;
  if gid is null or gid is distinct from locked_gid then raise exception 'Refresh your current town.'; end if;
  if target_id is null then
    if expected_week is not null then raise exception 'Invalid purchase.'; end if;
    perform public.pn_require_sack_space(uid);
    balance:=public.pn_total_dollars(uid);
    if balance<1 then raise exception 'You need 1 BUX.'; end if;
    insert into public.care_inventory as inv(user_id,item,quantity) values(uid,item,1)
      on conflict on constraint care_inventory_pkey do update set quantity=inv.quantity+1 returning inv.quantity into remaining;
    insert into public.bux_ledger(user_id,delta,reason) values(uid,-1,'care');
    result:=jsonb_build_object('quantity',remaining,'dollars',balance-1);
  else
    wk:=public.pn_week_start(t);
    if (select current_week from public.groups where id=gid) is distinct from wk then
      raise exception 'Start the new week, then try again.';
    end if;
    if expected_week is distinct from wk then raise exception 'Your week changed. Choose your current ward.'; end if;
    select * into a from public.assignments where group_id=gid and week_start=wk and caretaker_id=uid and starts_on<=t;
    if a.ward_id is distinct from target_id or not exists(select 1 from public.town_memberships where user_id=target_id and group_id=gid) then
      raise exception 'Choose your current ward.';
    end if;
    s:=public.pn_catch_up(gid,wk,target_id,t);
    if s is null then raise exception 'Your ward is not in town yet.'; end if;
    meter:=case when item='food' then 'fed' else 'clean' end;
    if (item='food' and s.fed>=3) or (item='soap' and s.clean>=3) then raise exception 'That meter is already full.'; end if;
    update public.care_inventory c set quantity=c.quantity-1 where c.user_id=uid and c.item=pn_care_action.item and c.quantity>0 returning c.quantity into remaining;
    if not found then raise exception 'Your sack has none. Get one in the shop.'; end if;
    update public.ward_state set fed=s.fed+case when item='food' then 1 else 0 end,
      clean=s.clean+case when item='soap' then 1 else 0 end,
      splatted=case when item='soap' then false else s.splatted end
      where group_id=gid and week_start=wk and ward_id=target_id;
    insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,detail,occurred_at)
      select gid,'care',uid,request_id::text,p.display_name,p.look,
        case when target_id<>uid then (select display_name from public.profiles where id=target_id) end,meter,clock_timestamp()
      from public.profiles p where p.id=uid;
    result:=jsonb_build_object('quantity',remaining,'ward',target_id,'improved',meter);
  end if;
  insert into public.care_receipts values(uid,request_id,item,target_id,expected_week,result);
  return result;
end $$;

create or replace function public.buy_sign(request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; receipt public.sign_receipts; balance int; quantity int; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing sign request ID.'; end if;
  select * into receipt from public.sign_receipts r where r.user_id=uid and r.request_id=buy_sign.request_id;
  if found then
    if receipt.operation <> 'buy' then raise exception 'Sign request ID already used.'; end if;
    return receipt.result;
  end if;
  if gid is null then raise exception 'Choose your current town.'; end if;
  if not public.pn_town_expanded(gid) then raise exception 'Markers unlock when your town expands.'; end if;
  perform public.pn_require_sack_space(uid);
  balance := public.pn_total_dollars(uid);
  if balance < 3 then raise exception 'You need 3 BUX to buy a sign.'; end if;
  insert into public.sign_inventory as inv (user_id, quantity) values (uid, 1)
    on conflict (user_id) do update set quantity=inv.quantity+1 returning inv.quantity into quantity;
  insert into public.bux_ledger(user_id, delta, reason) values (uid,-3,'billboard');
  result := jsonb_build_object('signs',quantity,'dollars',balance-3);
  insert into public.sign_receipts values(uid,request_id,'buy',null,null,result);
  return result;
end $$;

create or replace function public.pn_tomato_action(request_id text, target_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  town_id uuid;
  wk date;
  receipt public.tomato_receipts;
  outcome text;
  s public.ward_state;
begin
  if actor is null then raise exception 'Not signed in.'; end if;
  if request_id is null or length(request_id) not between 1 and 128 then
    raise exception 'Invalid request ID.';
  end if;
  perform p.id from public.profiles p where p.id in (actor, target_id)
    order by p.id for no key update;
  select * into receipt from public.tomato_receipts r
    where r.actor_id = actor and r.request_id = $1;
  if found then
    if receipt.target_id is distinct from target_id then raise exception 'Request ID already used.'; end if;
    return receipt.action <> 'already_hit';
  end if;
  select p.group_id into town_id from public.profiles p where p.id = actor;
  if town_id is null then raise exception 'Join a town first.'; end if;
  if target_id is null then
    perform public.pn_require_sack_space(actor);
    if public.pn_total_dollars(actor) < 2 then raise exception 'You need 2 BUX.'; end if;
    outcome := 'buy';
  else
    if not exists (
      select 1 from public.town_memberships m where m.user_id = target_id and m.group_id = town_id
    ) then raise exception 'Choose a member of your town.'; end if;
    select g.current_week into wk from public.groups g where g.id = town_id;
    if exists (select 1 from public.assignments a
      where a.group_id = town_id and a.week_start = wk and a.starts_on <= public.pn_today()
        and a.caretaker_id = actor and a.ward_id = target_id) then
      raise exception 'You cannot throw a tomato at your own ward.';
    end if;
    s := public.pn_catch_up(town_id, wk, $2, public.pn_today());
    if s is null then raise exception 'They''re at the bus stop. Tomatoes only reach people in town this week.'; end if;
    if s.splatted then
      outcome := 'already_hit';
    elsif s.clean = 0 then
      raise exception 'Their Clean is already at 0.';
    else
      if public.pn_tomatoes(actor) < 1 then raise exception 'You need a tomato.'; end if;
      update public.ward_state w set clean = s.clean - 1, splatted = true
       where w.group_id = town_id and w.week_start = wk and w.ward_id = $2;
      outcome := 'throw';
    end if;
  end if;
  insert into public.tomato_receipts (actor_id, request_id, target_id, action)
    values (actor, $1, $2, outcome);
  return outcome <> 'already_hit';
end $$;

revoke execute on function public.pn_care_action(text,uuid,date,uuid), public.pn_tomato_action(text,uuid)
  from public, anon, authenticated;
revoke execute on function public.buy_sign(uuid) from public, anon;
grant execute on function public.buy_sign(uuid) to authenticated;

commit;
