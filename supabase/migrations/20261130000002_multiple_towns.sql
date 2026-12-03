-- An account keeps one profile and one habit list, but may live in several towns.
-- profiles.group_id, slot, leaving and reveal_seen_week remain the selected-town
-- projection for older actions; town_memberships is the membership source of truth.
create table public.town_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  slot int not null check (slot between 0 and 11),
  leaving boolean not null default false,
  reveal_seen_week date,
  joined_at timestamptz not null default now(),
  primary key (user_id, group_id),
  unique (group_id, slot)
);
create index town_memberships_group_idx on public.town_memberships(group_id);
-- The town a person is viewing is always one they live in. Backfills existing
-- residents, and guards any direct write to the selected town.
create function public.pn_free_slot(gid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select s from generate_series(0,11) s
  where not exists(select 1 from public.town_memberships m where m.group_id=gid and m.slot=s)
  order by s limit 1
$$;
revoke execute on function public.pn_free_slot(uuid) from public,anon,authenticated;
create function public.pn_selected_town_is_home() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is not null and not exists(select 1 from public.town_memberships m
      where m.user_id=new.id and m.group_id=new.group_id) then
    insert into public.town_memberships(user_id,group_id,slot,leaving,reveal_seen_week)
    values(new.id,new.group_id,
      case when new.slot is not null and not exists(select 1 from public.town_memberships m
        where m.group_id=new.group_id and m.slot=new.slot) then new.slot else public.pn_free_slot(new.group_id) end,
      new.leaving,new.reveal_seen_week);
    update public.profiles p set slot=m.slot from public.town_memberships m
      where p.id=new.id and m.user_id=new.id and m.group_id=new.group_id and p.slot is distinct from m.slot;
  end if;
  return null;
end $$;
revoke execute on function public.pn_selected_town_is_home() from public,anon,authenticated;
do $$ declare p record; begin
  for p in select * from public.profiles where group_id is not null order by slot nulls last, created_at, id loop
    insert into public.town_memberships(user_id,group_id,slot,leaving,reveal_seen_week,joined_at)
    values(p.id,p.group_id,
      case when p.slot is not null and not exists(select 1 from public.town_memberships m
        where m.group_id=p.group_id and m.slot=p.slot) then p.slot else public.pn_free_slot(p.group_id) end,
      p.leaving,p.reveal_seen_week,p.created_at);
  end loop;
end $$;
update public.profiles p set slot=m.slot from public.town_memberships m
  where m.user_id=p.id and m.group_id=p.group_id and p.slot is distinct from m.slot;
create trigger pn_selected_town_is_home after insert or update of group_id on public.profiles
  for each row execute function public.pn_selected_town_is_home();
alter table public.town_memberships enable row level security;
revoke all on public.town_memberships from public,anon,authenticated;
grant all on public.town_memberships to service_role;

-- Membership checks for RLS do not recurse into membership RLS.
create function public.pn_is_town_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.town_memberships m where m.user_id=auth.uid() and m.group_id=gid)
$$;
create function public.pn_shares_town(other_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.town_memberships mine
    join public.town_memberships theirs on theirs.group_id=mine.group_id
    where mine.user_id=auth.uid() and theirs.user_id=other_user)
$$;
revoke execute on function public.pn_is_town_member(uuid),public.pn_shares_town(uuid) from public,anon;
grant execute on function public.pn_is_town_member(uuid),public.pn_shares_town(uuid) to authenticated;

drop policy "members read their group" on public.groups;
create policy "members read their towns" on public.groups
  for select to authenticated using (public.pn_is_town_member(id));
drop policy "read self and groupmates" on public.profiles;
create policy "read self and townmates" on public.profiles
  for select to authenticated using (id=auth.uid() or public.pn_shares_town(id));
drop policy "members read their group's ring" on public.assignments;
create policy "members read their towns' rings" on public.assignments
  for select to authenticated using (public.pn_is_town_member(group_id));

-- Keep the selected town's reveal state when the client marks it seen.
create function public.pn_sync_selected_reveal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is not null then
    update public.town_memberships set reveal_seen_week=new.reveal_seen_week
      where user_id=new.id and group_id=new.group_id;
  end if;
  return null;
end $$;
create trigger pn_sync_selected_reveal after update of reveal_seen_week on public.profiles
  for each row execute function public.pn_sync_selected_reveal();
revoke execute on function public.pn_sync_selected_reveal() from public,anon,authenticated;

-- A changed selected-town pointer is not a move out. Leaving and account
-- deletion call the hand-off routine explicitly.
drop trigger pn_hand_on_after_move_out on public.profiles;

create function public.pn_activate_town(uid uuid, gid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare membership public.town_memberships;
begin
  if gid is null then
    update public.profiles set group_id=null,slot=null,leaving=false,reveal_seen_week=null where id=uid;
    return;
  end if;
  select * into membership from public.town_memberships m where m.user_id=uid and m.group_id=gid;
  if not found then raise exception 'You are not in that town.'; end if;
  update public.profiles set group_id=gid,slot=membership.slot,leaving=membership.leaving,
    reveal_seen_week=membership.reveal_seen_week where id=uid;
end $$;
revoke execute on function public.pn_activate_town(uuid,uuid) from public,anon,authenticated;

create function public.pn_switch_town(town_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform 1 from public.profiles where id=uid for no key update;
  perform public.pn_activate_town(uid,town_id);
end $$;
revoke execute on function public.pn_switch_town(uuid) from public,anon;
grant execute on function public.pn_switch_town(uuid) to authenticated;

create function public.pn_my_towns() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',g.id,'name',g.name,'creator_id',g.creator_id,
    'current_week',g.current_week,'member_count',
      (select count(*) from public.town_memberships others where others.group_id=g.id),
    'selected',p.group_id=g.id
  ) order by m.joined_at,g.id),'[]'::jsonb)
  from public.town_memberships m
  join public.groups g on g.id=m.group_id
  join public.profiles p on p.id=m.user_id
  where m.user_id=auth.uid()
$$;
revoke execute on function public.pn_my_towns() from public,anon;
grant execute on function public.pn_my_towns() to authenticated;

create or replace function public.pn_join_locked(uid uuid, gid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare free_slot int;
begin
  perform 1 from public.groups where id=gid for update;
  if not found then raise exception 'That town code is not valid.'; end if;
  perform 1 from public.profiles where id=uid for no key update;
  if exists(select 1 from public.town_memberships where user_id=uid and group_id=gid) then
    perform public.pn_activate_town(uid,gid);
    return;
  end if;
  if (select count(*) from public.town_memberships where group_id=gid)>=12 then
    raise exception 'This town is full (12 people).';
  end if;
  select s into free_slot from generate_series(0,11) s
    where not exists(select 1 from public.town_memberships m where m.group_id=gid and m.slot=s)
    order by s limit 1;
  insert into public.town_memberships(user_id,group_id,slot) values(uid,gid,free_slot);
  perform public.pn_activate_town(uid,gid);
end $$;

create or replace function public.create_group(group_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); gid uuid; clean_name text:=btrim(group_name);
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 40 then
    raise exception 'Choose a town name of 1 to 40 characters.';
  end if;
  insert into public.groups(name,creator_id) values(clean_name,uid) returning id into gid;
  perform public.pn_join_locked(uid,gid);
  return gid;
end $$;

create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select id into gid from public.groups where invite_code=upper(btrim(code));
  if gid is null then raise exception 'That town code is not valid.'; end if;
  perform public.pn_join_locked(uid,gid);
  return gid;
end $$;

create or replace function public.pn_pass_town_on(gid uuid, old_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare heir uuid;
begin
  perform 1 from public.groups g where g.id=gid and g.creator_id=old_owner for update;
  if not found then return; end if;
  loop
    select m.user_id into heir from public.town_memberships m
      where m.group_id=gid and m.user_id<>old_owner
      order by m.leaving,m.slot,m.joined_at,m.user_id limit 1;
    exit when heir is null;
    perform 1 from public.town_memberships m where m.user_id=heir and m.group_id=gid for update;
    exit when found;
    heir:=null;
  end loop;
  if heir is not null then
    update public.groups set creator_id=heir where id=gid;
  elsif not exists(select 1 from public.town_memberships where user_id=old_owner and group_id=gid) then
    delete from public.groups where id=gid;
  end if;
end $$;

create or replace function public.set_leaving(want boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); gid uuid; started date; fallback uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select group_id into gid from public.profiles where id=uid;
  if gid is null then return; end if;
  select current_week into started from public.groups where id=gid for update;
  perform 1 from public.profiles where id=uid for no key update;
  if started is null and want then
    delete from public.town_memberships where user_id=uid and group_id=gid;
    select group_id into fallback from public.town_memberships where user_id=uid
      order by joined_at,group_id limit 1;
    perform public.pn_activate_town(uid,fallback);
    perform public.pn_pass_town_on(gid,uid);
  else
    update public.town_memberships set leaving=want where user_id=uid and group_id=gid;
    update public.profiles set leaving=want where id=uid;
  end if;
end $$;

create or replace function public.pn_ring_input(gid uuid, ws date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'members',(select coalesce(jsonb_agg(m.user_id order by m.slot),'[]'::jsonb)
      from public.town_memberships m join public.profiles p on p.id=m.user_id
      where m.group_id=gid and not m.leaving and p.look is not null
        and public.pn_active_habit_count(p.id,greatest(ws,public.pn_today()))>0),
    'last',(select coalesce(jsonb_agg(jsonb_build_object('caretaker',caretaker_id,'ward',ward_id)),'[]'::jsonb)
      from public.assignments where group_id=gid
        and week_start=(select max(week_start) from public.assignments where group_id=gid and week_start<ws)))
$$;

create or replace function public.pn_apply_week(gid uuid, ws date, first_day date, pairs jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.groups; expected uuid[]; cs uuid[]; wds uuid[];
  leaver uuid; fallback uuid;
begin
  select * into g from public.groups where id=gid for update;
  if not found then raise exception 'No such group'; end if;
  if g.current_week is not null and g.current_week>=ws then return false; end if;
  if extract(isodow from ws)<>1 then raise exception 'Week must start on a Monday'; end if;
  for leaver in select user_id from public.town_memberships
    where group_id=gid and leaving order by user_id loop
    delete from public.town_memberships where user_id=leaver and group_id=gid;
    if (select group_id from public.profiles where id=leaver)=gid then
      select group_id into fallback from public.town_memberships where user_id=leaver
        order by joined_at,group_id limit 1;
      perform public.pn_activate_town(leaver,fallback);
    end if;
  end loop;
  if not exists(select 1 from public.town_memberships where user_id=g.creator_id and group_id=gid) then
    perform public.pn_pass_town_on(gid,g.creator_id);
    if not exists(select 1 from public.groups where id=gid) then return false; end if;
  end if;
  select coalesce(array_agg(x::uuid order by x),'{}') into expected
    from jsonb_array_elements_text(public.pn_ring_input(gid,ws)->'members') x;
  select coalesce(array_agg((p->>'caretaker')::uuid order by p->>'caretaker'),'{}'),
    coalesce(array_agg((p->>'ward')::uuid order by p->>'ward'),'{}')
    into cs,wds from jsonb_array_elements(pairs) p;
  if cs<>expected or wds<>expected then raise exception 'Ring does not match the current members'; end if;
  insert into public.assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
    select gid,ws,first_day,(p->>'caretaker')::uuid,(p->>'ward')::uuid from jsonb_array_elements(pairs) p;
  update public.groups set current_week=ws,started_on=coalesce(started_on,first_day) where id=gid;
  return true;
end $$;

-- The selected town renders every member, even when another town is selected
-- on that member's own device.
create or replace function public.pn_town() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid:=auth.uid(); t date:=public.pn_today(); ws date:=public.pn_week_start(t);
  me record; g record; members jsonb; ring_week date;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into me from public.profiles where id=uid;
  if not found then return jsonb_build_object('today',t,'week_start',ws,'me',null,'towns','[]'::jsonb); end if;
  select * into g from public.groups where id=me.group_id;
  ring_week:=coalesce(g.current_week,ws);
  select coalesce(jsonb_agg(member order by (member->>'slot')::int),'[]'::jsonb) into members from (
    select jsonb_build_object(
      'id',p.id,'name',p.display_name,'pronouns',p.pronouns,'look',p.look,'slot',m.slot,
      'leaving',m.leaving,
      'ready',(p.look is not null and public.pn_active_habit_count(p.id,t)>0),
      'in_ring',(asg_c.caretaker_id is not null),
      'ward_id',asg_c.ward_id,'caretaker_id',asg_w.caretaker_id,
      'tomatoed',coalesce(case when st.ward_id is not null then st.splatted end,false),
      'clean',case when st.ward_id is not null then greatest(0,st.clean-public.pn_drain_count(st.drained_through,st.week_start,t)) end,
      'fed',case when st.ward_id is not null then greatest(0,st.fed-public.pn_drain_count(st.drained_through,st.week_start,t)) end,
      'dollars',case when p.id=uid then public.pn_total_dollars(p.id) else null end,
      'habit_names',(select coalesce(jsonb_agg(h.name order by h.position,h.id),'[]'::jsonb)
        from public.habits h where h.user_id=p.id and h.starts_on<=t and (h.ends_on is null or h.ends_on>t)),
      'days',(select jsonb_agg(jsonb_build_object('day',d::date,
        'done',case when d::date<=t then (select count(*) from public.habit_logs hl where hl.user_id=p.id and hl.day=d::date) end,
        'total',public.pn_active_habit_count(p.id,d::date)) order by d)
        from generate_series(ws,ws+6,interval '1 day') d)
    ) member
    from public.town_memberships m join public.profiles p on p.id=m.user_id
    left join public.assignments asg_c on asg_c.group_id=m.group_id and asg_c.week_start=ring_week and asg_c.caretaker_id=p.id
    left join public.assignments asg_w on asg_w.group_id=m.group_id and asg_w.week_start=ring_week and asg_w.ward_id=p.id
    left join public.ward_state st on st.group_id=m.group_id and st.week_start=ring_week and st.ward_id=p.id
    where m.group_id=me.group_id and me.group_id is not null
  ) visible_members;
  return jsonb_build_object(
    'today',t,'week_start',ws,'towns',public.pn_my_towns(),
    'me',jsonb_build_object('id',me.id,'name',me.display_name,'pronouns',me.pronouns,'look',me.look,
      'food',coalesce((select quantity from public.care_inventory where user_id=uid and item='food'),0),
      'soap',coalesce((select quantity from public.care_inventory where user_id=uid and item='soap'),0),
      'signs',coalesce((select quantity from public.sign_inventory where user_id=uid),0),
      'tomatoes',public.pn_tomatoes(uid),'group_id',me.group_id,'leaving',me.leaving,'reveal_seen_week',me.reveal_seen_week),
    'group',case when g.id is null then null else jsonb_build_object(
      'id',g.id,'name',g.name,'invite_code',g.invite_code,'creator_id',g.creator_id,
      'billboard',(select b.message from public.town_billboards b where b.group_id=g.id),
      'billboard_by',(select b.author_name from public.town_billboards b where b.group_id=g.id),
      'started_on',g.started_on,'current_week',g.current_week,
      'needs_rollover',(g.current_week is not null and g.current_week<ws)) end,
    'members',members,
    'last_ring',(select coalesce(jsonb_agg(jsonb_build_object('caretaker_id',caretaker_id,'ward_id',ward_id)),'[]'::jsonb)
      from public.assignments where group_id=me.group_id and week_start=ring_week-7)
  );
end $$;

-- Membership checks that used to compare profiles.group_id.
create or replace function public.pn_member_day(member_id uuid, on_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); t date:=public.pn_today(); gid uuid; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if on_day is null or on_day<public.pn_week_start(t) or on_day>t then
    raise exception 'Choose a past or current day this week.';
  end if;
  select p.group_id into gid from public.profiles p where p.id=uid;
  if gid is null or not exists(select 1 from public.town_memberships m where m.user_id=member_id and m.group_id=gid)
    then raise exception 'Choose a current member of your town.'; end if;
  select jsonb_build_object('member_id',member_id,'day',on_day,
    'done',count(*) filter (where h.done),'total',count(*),
    'habits',coalesce(jsonb_agg(jsonb_build_object('name',h.name,'done',h.done) order by h.position,h.id),'[]'::jsonb)
  ) into result from (
    select h.id,h.name,h.position,exists(select 1 from public.habit_logs l
      where l.habit_id=h.id and l.user_id=member_id and l.day=on_day) as done
    from public.habits h
    where h.user_id=member_id and h.starts_on<=on_day and (h.ends_on is null or h.ends_on>on_day)
  ) h;
  return result;
end $$;

create or replace function public.pn_catch_up(gid uuid, wk date, wid uuid, as_of date) returns public.ward_state
language plpgsql security definer set search_path = '' as $$
declare s public.ward_state; b date; before_clean int; before_fed int; pn text; plook jsonb;
begin
  select * into s from public.ward_state w where w.group_id=gid and w.week_start=wk and w.ward_id=wid for update;
  if not found then return null; end if;
  if public.pn_drain_count(s.drained_through,wk,as_of)=0 then return s; end if;
  select p.display_name,p.look into pn,plook from public.profiles p
    join public.town_memberships m on m.user_id=p.id and m.group_id=gid where p.id=wid;
  for b in select d::date from generate_series(s.drained_through+1,least(as_of,wk+6),interval '1 day') d loop
    before_clean:=s.clean; before_fed:=s.fed;
    select d.new_clean,d.new_fed into s.clean,s.fed from public.pn_after_drain(s.clean,s.fed,s.splatted,1) d;
    if s.clean<before_clean and s.clean<=1 then
      insert into public.meter_events(group_id,week_start,ward_id,boundary,meter,level) values(gid,wk,wid,b,'clean',s.clean) on conflict do nothing;
      insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,detail,occurred_at)
      values(gid,'dirty',wid,b::text||':clean',coalesce(pn,'Former resident'),plook,'clean'||s.clean,
             (b+time '03:00') at time zone 'America/Los_Angeles') on conflict do nothing;
    end if;
    if s.fed<before_fed and s.fed<=1 then
      insert into public.meter_events(group_id,week_start,ward_id,boundary,meter,level) values(gid,wk,wid,b,'fed',s.fed) on conflict do nothing;
      insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,detail,occurred_at)
      values(gid,'dirty',wid,b::text||':fed',coalesce(pn,'Former resident'),plook,'fed'||s.fed,
             (b+time '03:00') at time zone 'America/Los_Angeles') on conflict do nothing;
    end if;
  end loop;
  s.drained_through:=least(as_of,wk+6);
  update public.ward_state w set clean=s.clean,fed=s.fed,drained_through=s.drained_through
   where w.group_id=gid and w.week_start=wk and w.ward_id=wid;
  return s;
end $$;

-- One habit check shows up in every town the person lives in.
create or replace function public.pn_history_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,detail,occurred_at)
  select m.group_id,'task',new.habit_id,new.day::text,p.display_name,p.look,
         case when new.improves is not null and a.ward_id<>p.id then w.display_name end,
         coalesce(new.improves,case when new.bux>0 then 'bux' end),
         new.created_at
  from public.town_memberships m
  join public.profiles p on p.id=m.user_id
  left join public.assignments a on a.group_id=m.group_id and a.caretaker_id=p.id
    and a.week_start=public.pn_week_start(new.day) and a.starts_on<=new.day
  left join public.profiles w on w.id=a.ward_id
  where m.user_id=new.user_id
  on conflict do nothing;
  return null;
end $$;

create or replace function public.pn_history_throw() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,occurred_at)
  select p.group_id,'tomato',p.id,new.request_id,p.display_name,p.look,t.display_name,now()
  from public.profiles p
  join public.town_memberships tm on tm.group_id=p.group_id and tm.user_id=new.target_id
  join public.profiles t on t.id=tm.user_id
  where p.id=new.actor_id;
  return null;
end $$;

-- Care, tomatoes, undo and disband check town membership, not the selected town.
CREATE OR REPLACE FUNCTION public.pn_care_action(item text, target_id uuid, expected_week date, request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.pn_tomato_action(request_id text, target_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.undo_habit(habit uuid, on_day date DEFAULT NULL::date, request_id uuid DEFAULT gen_random_uuid(), expected_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid(); t date := public.pn_today(); d date := coalesce(on_day, public.pn_today());
  l public.habit_logs; a public.assignments; s public.ward_state; gid uuid; pname text; plook jsonb;
  receipt public.undo_receipts; result jsonb;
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
  if d <> t then raise exception 'Only today''s habits can be undone.'; end if;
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

  perform set_config('pn.undo', habit::text || ':' || d::text, true);
  delete from public.habit_logs hl where hl.habit_id = habit and hl.day = d;
  perform set_config('pn.undo', '', true);
  -- Deleting the log already removes l.bux from accounting. Offset that removal
  -- so the total change is exactly -1, including legacy zero-reward checks.
  insert into public.bux_ledger (user_id, delta, reason, habit_id, day) values (uid, l.bux - 1, 'undo', habit, d);

  -- History keeps the original check and adds the undo. The check's key is freed so a re-check can log again.
  update public.town_history set source_key = source_key || ':undone:' || gen_random_uuid()::text
   where kind = 'task' and source_id = habit and source_key = d::text;
  select p.display_name, p.look into pname, plook from public.profiles p where p.id = uid;
  insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
    select m.group_id, 'undo', habit, d::text || ':undo:' || gen_random_uuid()::text, pname, plook, 'undo', now()
    from public.town_memberships m where m.user_id = uid;

  result := jsonb_build_object('changed', true, 'improved', l.improves, 'bux_refunded', l.bux,
    'clean_before', clean_before, 'clean', nc, 'fed_before', fed_before, 'fed', nf,
    'dollars_before', money_before, 'dollars', public.pn_total_dollars(uid));
  insert into public.undo_receipts values (uid, request_id, habit, d, result);
  return result;
end $function$;

CREATE OR REPLACE FUNCTION public.disband_town(town_id uuid, confirmed_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); g public.groups; gid uuid; resident uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- Join/start/rollover/care use the town-before-profile order. NO KEY UPDATE
  -- also lets an existing profile-locked habit/sign action finish its FK checks.
  select * into g from public.groups where id = town_id for no key update;
  if not found then
    -- A second SELECT sees the receipt committed by a concurrent successful
    -- deletion after our town lock waited. Never infer a town from the profile.
    if exists (select 1 from public.disbanded_towns d where d.town_id = disband_town.town_id
      and d.creator_id = uid and d.confirmed_name = disband_town.confirmed_name) then return; end if;
    raise exception 'This town no longer exists or is not yours.';
  end if;
  if g.creator_id <> uid then raise exception 'Only the current town creator can disband this town.'; end if;
  -- Same sorted order as tomato actions, including residents who are leaving.
  perform p.id from public.profiles p join public.town_memberships m on m.user_id = p.id
    where m.group_id = town_id order by p.id for no key update;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if confirmed_name is distinct from g.name then raise exception 'Type the current town name exactly to disband it.'; end if;
  -- Drains lock state before inserting history/meter events. Let them finish
  -- before DELETE upgrades the town lock and cascades through assignments.
  perform w.ward_id from public.ward_state w where w.group_id = town_id
    order by w.week_start, w.ward_id for update;
  insert into public.disbanded_towns(town_id, creator_id, confirmed_name) values(town_id, uid, g.name);
  -- Residents who were viewing this town fall back to another town they live in.
  delete from public.town_memberships where group_id = town_id;
  for resident in select p.id from public.profiles p where p.group_id = town_id loop
    perform public.pn_activate_town(resident, (select m.group_id from public.town_memberships m
      where m.user_id = resident order by m.joined_at, m.group_id limit 1));
  end loop;
  -- Cascades: assignments -> ward_state/meter_events; town_history; billboard.
  -- BUX = habit_logs.bux + bux_ledger.delta - tomato purchases. None of those,
  -- nor account inventories/receipts (including old billboard receipts), has
  -- a cascading group FK. Do not delete or rewrite any of them.
  delete from public.groups where id = town_id;
end $function$;
