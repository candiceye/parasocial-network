-- Future checks earn BUX. Historical log effects, balances and undo stay untouched.
create or replace function public.log_habit(habit uuid, improves text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); wid uuid; balance int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform id from public.profiles where id=uid for no key update;
  if not exists(select 1 from public.habits h where h.id=habit and h.user_id=uid and h.starts_on<=t and (h.ends_on is null or h.ends_on>t)) then
    raise exception 'That habit is not active today.';
  end if;
  select a.ward_id into wid from public.assignments a join public.profiles p on p.id=uid and p.group_id=a.group_id
    where a.caretaker_id=uid and a.week_start=public.pn_week_start(t) and a.starts_on<=t;
  if exists(select 1 from public.habit_logs where habit_id=habit and day=t) then
    return jsonb_build_object('changed',false,'ward',wid);
  end if;
  balance := public.pn_total_dollars(uid);
  insert into public.habit_logs(habit_id,user_id,day,improves,bux) values(habit,uid,t,null,1);
  return jsonb_build_object('changed',true,'ward',wid,'improved',null,'dollars_before',balance,'dollars',balance+1);
end $$;

alter table public.bux_ledger drop constraint bux_ledger_reason_check;
alter table public.bux_ledger add constraint bux_ledger_reason_check check(reason in ('undo','billboard','care'));
alter table public.town_history drop constraint town_history_kind_check;
alter table public.town_history add constraint town_history_kind_check check(kind in ('task','dirty','tomato','undo','care'));
create table public.care_inventory (
  user_id uuid not null references auth.users on delete cascade,
  item text not null check(item in ('food','soap')),
  quantity int not null default 0 check(quantity>=0),
  primary key(user_id,item)
);
create table public.care_receipts (
  user_id uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  item text not null,
  target_id uuid,
  expected_week date,
  result jsonb not null,
  primary key(user_id,request_id)
);
alter table public.care_inventory enable row level security;
alter table public.care_receipts enable row level security;
revoke all on public.care_inventory,public.care_receipts from public,anon,authenticated;
grant all on public.care_inventory,public.care_receipts to service_role;

-- A null target buys; a target uses. The receipt binds the exact original payload.
create function public.pn_care_action(item text, target_id uuid, expected_week date, request_id uuid) returns jsonb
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
    if a.ward_id is distinct from target_id or not exists(select 1 from public.profiles where id=target_id and group_id=gid) then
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
create function public.buy_care(item text, request_id uuid) returns jsonb
language sql security definer set search_path='' as $$select public.pn_care_action(item,null,null,request_id)$$;
create function public.use_care(item text, target_id uuid, expected_week date, request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if target_id is null then raise exception 'Choose your current ward.'; end if;
  return public.pn_care_action(item,target_id,expected_week,request_id);
end $$;
revoke execute on function public.pn_care_action(text,uuid,date,uuid) from public,anon,authenticated;
revoke execute on function public.buy_care(text,uuid),public.use_care(text,uuid,date,uuid) from public,anon;
grant execute on function public.buy_care(text,uuid),public.use_care(text,uuid,date,uuid) to authenticated;

create or replace function public.pn_town() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); ws date := public.pn_week_start(t);
        me record; g record; members jsonb; ring_week date;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into me from public.profiles where id = uid;
  if not found then return jsonb_build_object('today', t, 'week_start', ws, 'me', null); end if;
  select * into g from public.groups where id = me.group_id;
  ring_week := coalesce(g.current_week, ws);

  select coalesce(jsonb_agg(m order by (m->>'slot')::int), '[]'::jsonb) into members from (
    select jsonb_build_object(
      'id', p.id, 'name', p.display_name, 'pronouns', p.pronouns, 'look', p.look, 'slot', p.slot,
      'leaving', p.leaving,
      'ready', (p.look is not null and public.pn_active_habit_count(p.id, t) > 0),
      'in_ring', (asg_c.caretaker_id is not null),
      'ward_id', asg_c.ward_id,
      'caretaker_id', asg_w.caretaker_id,
      'tomatoed', coalesce(case when st.ward_id is not null then st.splatted end, false),
      'clean', case when st.ward_id is not null then greatest(0, st.clean - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'fed', case when st.ward_id is not null then greatest(0, st.fed - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'dollars', case when p.id = uid then public.pn_total_dollars(p.id) else null end,
      'habit_names', (select coalesce(jsonb_agg(h.name order by h.position, h.id), '[]'::jsonb)
        from public.habits h where h.user_id = p.id and h.starts_on <= t
          and (h.ends_on is null or h.ends_on > t)),
      'days', (
        select jsonb_agg(jsonb_build_object(
          'day', d::date,
          'done', case when d::date <= t then (select count(*) from public.habit_logs hl where hl.user_id = p.id and hl.day = d::date) end,
          'total', public.pn_active_habit_count(p.id, d::date)) order by d)
        from generate_series(ws, ws + 6, interval '1 day') d)
    ) m
    from public.profiles p
    left join public.assignments asg_c on asg_c.group_id = p.group_id and asg_c.week_start = ring_week and asg_c.caretaker_id = p.id
    left join public.assignments asg_w on asg_w.group_id = p.group_id and asg_w.week_start = ring_week and asg_w.ward_id = p.id
    left join public.ward_state st on st.group_id = p.group_id and st.week_start = ring_week and st.ward_id = p.id
    where p.group_id = me.group_id and me.group_id is not null
  ) s;

  return jsonb_build_object(
    'today', t, 'week_start', ws,
    'me', jsonb_build_object('id', me.id, 'name', me.display_name, 'pronouns', me.pronouns, 'look', me.look,
                             'food', coalesce((select quantity from public.care_inventory where user_id=uid and item='food'),0),
                             'soap', coalesce((select quantity from public.care_inventory where user_id=uid and item='soap'),0),
                             'signs', coalesce((select quantity from public.sign_inventory where user_id=uid),0),
                             'tomatoes', public.pn_tomatoes(uid), 'group_id', me.group_id, 'leaving', me.leaving, 'reveal_seen_week', me.reveal_seen_week),
    'group', case when g.id is null then null else jsonb_build_object(
      'id', g.id, 'name', g.name, 'invite_code', g.invite_code, 'creator_id', g.creator_id,
      'billboard', (select b.message from public.town_billboards b where b.group_id = g.id),
      'started_on', g.started_on, 'current_week', g.current_week,
      'needs_rollover', (g.current_week is not null and g.current_week < ws)) end,
    'members', members,
    'last_ring', (select coalesce(jsonb_agg(jsonb_build_object('caretaker_id', caretaker_id, 'ward_id', ward_id)), '[]'::jsonb)
                  from public.assignments where group_id = me.group_id and week_start = ring_week - 7)
  );
end $$;


-- Only a brand-new game's first ring starts at 2/2. pn_apply_week inserts
-- assignments before setting current_week; later Monday rings still start at 3/3.
-- No existing state is updated by this migration.
create or replace function public.pn_ward_state_init() returns trigger
language plpgsql security definer set search_path='' as $$
declare initial int;
begin
  select case when current_week is null then 2 else 3 end into initial from public.groups where id=new.group_id;
  insert into public.ward_state(group_id,week_start,ward_id,clean,fed,drained_through)
  values(new.group_id,new.week_start,new.ward_id,initial,initial,greatest(new.starts_on,public.pn_today()));
  return null;
end $$;
revoke execute on function public.pn_ward_state_init() from public,anon,authenticated;
