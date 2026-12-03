-- Weekly start and rollover accept exactly one cycle, not disconnected pairs.
create or replace function public.pn_apply_week(gid uuid, ws date, first_day date, pairs jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.groups; expected uuid[]; cs uuid[]; wds uuid[];
  leaver uuid; fallback uuid; cursor_id uuid; visited uuid[]; step int;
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
  -- A permutation can contain disconnected pairs. Walk the whole cycle too.
  if cardinality(expected)>0 then
    cursor_id:=expected[1]; visited:='{}';
    for step in 1..cardinality(expected) loop
      if cursor_id=any(visited) then raise exception 'Ring must be one cycle through every member'; end if;
      visited:=array_append(visited,cursor_id);
      select (p->>'ward')::uuid into cursor_id from jsonb_array_elements(pairs) p
        where (p->>'caretaker')::uuid=cursor_id;
    end loop;
    if cursor_id is distinct from expected[1] then
      raise exception 'Ring must be one cycle through every member';
    end if;
  end if;
  insert into public.assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
    select gid,ws,first_day,(p->>'caretaker')::uuid,(p->>'ward')::uuid from jsonb_array_elements(pairs) p;
  update public.groups set current_week=ws,started_on=coalesce(started_on,first_day) where id=gid;
  return true;
end $$;
