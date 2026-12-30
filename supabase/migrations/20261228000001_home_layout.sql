-- Homes can be rearranged. Anything with a place in the room can be moved and turned to face the other
-- way, and furniture can be recolored for free once it is owned. Each home remembers where things were
-- set down and what colors they were given; anything not listed is the way it came. The app that is
-- already out keeps working: it ignores the two new parts of pn_home_states.
begin;

-- spots: {"sofa": {"at": [i, j], "turn": false}, "tank": {...}}, in floor tiles from the back corner of the room.
-- colors: {"sofa_cord": "#ec8b3f"}.
alter table public.home_styles
  add column spots jsonb not null default '{}'::jsonb,
  add column colors jsonb not null default '{}'::jsonb;

-- The names places are kept under. Mirrors spotOf in shared/furniture.ts: the rugs, the bedside lamps
-- and the sofas share one place each, and everything else with a price has a place of its own.
create function public.pn_furniture_spot(spot text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(spot in ('rug', 'bedside', 'sofa') or (public.pn_furniture_price(spot) > 0 and public.pn_furniture_slot(spot) is null), false)
$$;

-- Set one of your things down: where its back corner goes, and whether it is turned. The app keeps
-- things from standing in each other; the database only keeps them inside the room (3.5 tiles each way).
-- The mattress every home starts with moves as the bed, so the bed's place needs no buying.
create function public.place_furniture(spot text, at_i numeric, at_j numeric, turned boolean, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; place jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if not public.pn_furniture_spot(spot) then raise exception 'That cannot be moved.'; end if;
  if at_i is null or at_j is null or not (at_i between 0 and 3.5) or not (at_j between 0 and 3.5) then
    raise exception 'That is outside the room.';
  end if;
  if spot <> 'bed' and not exists (select 1 from public.home_furniture f
      where f.user_id = uid and f.group_id = gid and coalesce(public.pn_furniture_slot(f.item), f.item) = place_furniture.spot) then
    raise exception 'You do not own that yet.';
  end if;
  place := jsonb_build_object(spot, jsonb_build_object('at', jsonb_build_array(round(at_i, 4), round(at_j, 4)), 'turn', coalesce(turned, false)));
  insert into public.home_styles as s (user_id, group_id, spots) values (uid, gid, place)
  on conflict (user_id, group_id) do update set spots = s.spots || place;
  return (select s.spots from public.home_styles s where s.user_id = uid and s.group_id = gid);
end $$;

-- Recolor a piece of furniture you own, for free. Pets keep their own colors, and walls and floors are
-- picked in the shop. A null color goes back to the one it came in.
create function public.color_furniture(item text, color text, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if coalesce(public.pn_furniture_price(item), 0) = 0 or item like 'cat%' or item like 'dog\_%' then
    raise exception 'That cannot change color.';
  end if;
  if color is not null and color !~ '^#[0-9a-f]{6}$' then raise exception 'That is not a color.'; end if;
  if not exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = color_furniture.item) then
    raise exception 'You do not own that yet.';
  end if;
  if color is null then
    update public.home_styles s set colors = s.colors - item where s.user_id = uid and s.group_id = gid;
  else
    insert into public.home_styles as s (user_id, group_id, colors) values (uid, gid, jsonb_build_object(item, color))
    on conflict (user_id, group_id) do update set colors = s.colors || jsonb_build_object(item, color);
  end if;
  return coalesce((select s.colors from public.home_styles s where s.user_id = uid and s.group_id = gid), '{}'::jsonb);
end $$;

-- Every home in the caller's selected town, as before, now with where things were moved to and their
-- colors: {resident id: {items, uses, tv, spots, colors}}. The last two are left out when empty.
create or replace function public.pn_home_states() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return '{}'::jsonb; end if;
  return coalesce((
    select jsonb_object_agg(m.user_id, jsonb_build_object('items', coalesce(f.items, '[]'::jsonb), 'uses', coalesce(s.uses, '{}'::jsonb),
        'tv', case when s.tv_on then s.tv_channel else 0 end)
        || case when s.spots <> '{}'::jsonb then jsonb_build_object('spots', s.spots) else '{}'::jsonb end
        || case when s.colors <> '{}'::jsonb then jsonb_build_object('colors', s.colors) else '{}'::jsonb end)
    from public.town_memberships m
    left join (select h.user_id, jsonb_agg(h.item order by h.bought_at, h.item) as items from public.home_furniture h where h.group_id = gid group by h.user_id) f on f.user_id = m.user_id
    left join public.home_styles s on s.user_id = m.user_id and s.group_id = gid
    where m.group_id = gid and (f.items is not null or s.user_id is not null)), '{}'::jsonb);
end $$;

revoke execute on function public.pn_furniture_spot(text) from public, anon, authenticated;
revoke execute on function public.place_furniture(text, numeric, numeric, boolean, uuid), public.color_furniture(text, text, uuid) from public, anon;
grant execute on function public.place_furniture(text, numeric, numeric, boolean, uuid), public.color_furniture(text, text, uuid) to authenticated;

commit;
