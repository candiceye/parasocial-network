-- More for the inside of homes: pets, walls and floors, more furniture, a TV, and spots that hold
-- one of several things (the rug, the bedside lamp, the sofa, the wall, the floor). Everything
-- already bought stays. The app that is already out keeps working: pn_homes and buy_furniture keep
-- their shapes, and the newer app reads pn_home_states instead.
begin;

-- Mirrors shared/furniture.ts. Null for anything that is not for sale.
create or replace function public.pn_furniture_price(item text) returns int
language sql immutable set search_path = '' as $$
  select case item
    when 'plant' then 2 when 'picture' then 2 when 'rug' then 3 when 'rug_check' then 4
    when 'lamp' then 3 when 'lamp_globe' then 4 when 'shelf' then 4 when 'bed' then 5
    when 'lamp_donut' then 5 when 'tank' then 6 when 'lamp_floor' then 8
    when 'sofa_curvy' then 12 when 'sofa_low' then 12 when 'sofa_cord' then 12
    when 'tv' then 12 when 'luigi' then 50
    when 'cat' then 8 when 'cat_black' then 8 when 'cat_grey' then 8 when 'cat_siamese' then 8
    when 'dog_golden' then 10 when 'dog_shepherd' then 10 when 'dog_brown' then 10
    when 'wall_cream' then 3 when 'wall_sky' then 3 when 'wall_rose' then 3
    when 'wall_stripes' then 4 when 'wall_dots' then 4
    when 'floor_dark' then 3 when 'floor_tile' then 4 when 'floor_carpet' then 4 end
$$;

-- The spot a thing shares with others, or null when it has a spot of its own.
create function public.pn_furniture_slot(item text) returns text
language sql immutable set search_path = '' as $$
  select case
    when item in ('rug', 'rug_check') then 'rug'
    when item in ('lamp', 'lamp_globe') then 'bedside'
    when item in ('sofa_curvy', 'sofa_low', 'sofa_cord') then 'sofa'
    when item like 'wall\_%' then 'wall'
    when item like 'floor\_%' then 'floor' end
$$;

-- Anything with a price can be owned, so new things only need the two functions above.
alter table public.home_furniture drop constraint home_furniture_item_check;
alter table public.home_furniture add constraint home_furniture_item_check check (public.pn_furniture_price(item) is not null);

-- Per home: which thing is out in each shared spot ({"rug": "rug_check", ...}; a missing wall or
-- floor is the default one), and the TV. The channel is remembered while the TV is off, so the next
-- time it comes on it moves to the one after.
create table public.home_styles (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  uses jsonb not null default '{}'::jsonb,
  tv_on boolean not null default false,
  tv_channel int not null default 0 check (tv_channel between 0 and 5),
  primary key (user_id, group_id)
);
alter table public.home_styles enable row level security;
revoke all on public.home_styles from public, anon, authenticated;
grant select, insert, update, delete on public.home_styles to service_role;

-- As before, and a thing bought for a shared spot goes straight out.
create or replace function public.buy_furniture(item text, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; price int := public.pn_furniture_price(item); balance int; spot text := public.pn_furniture_slot(item);
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- The same account lock as every other purchase.
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if price is null then raise exception 'That furniture is not for sale.'; end if;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if (select g.current_week from public.groups g where g.id = gid) is null then raise exception 'The town has not started yet.'; end if;
  balance := public.pn_total_dollars(uid);
  if exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = buy_furniture.item) then
    return jsonb_build_object('bought', false, 'dollars', balance);
  end if;
  if balance < price then raise exception 'You need % BUX.', price; end if;
  perform public.pn_wallet_change(uid, gid, -price, 'buy_furniture');
  insert into public.home_furniture (user_id, group_id, item) values (uid, gid, buy_furniture.item);
  if spot is not null then
    insert into public.home_styles as s (user_id, group_id, uses) values (uid, gid, jsonb_build_object(spot, buy_furniture.item))
    on conflict (user_id, group_id) do update set uses = s.uses || jsonb_build_object(spot, buy_furniture.item);
  end if;
  return jsonb_build_object('bought', true, 'dollars', balance - price);
end $$;

-- Put one of your things out in its spot. A null item goes back to the default: the house's own wall,
-- the wooden floor, or whichever one you bought last.
create function public.use_furniture(slot text, item text, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if slot is null or slot not in ('wall', 'floor', 'rug', 'bedside', 'sofa') then raise exception 'That is not a spot in your home.'; end if;
  if item is null then
    update public.home_styles s set uses = s.uses - slot where s.user_id = uid and s.group_id = gid;
  else
    if public.pn_furniture_slot(item) is distinct from slot then raise exception 'That does not go there.'; end if;
    if not exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = use_furniture.item) then
      raise exception 'You do not own that yet.';
    end if;
    insert into public.home_styles as s (user_id, group_id, uses) values (uid, gid, jsonb_build_object(slot, use_furniture.item))
    on conflict (user_id, group_id) do update set uses = s.uses || jsonb_build_object(slot, use_furniture.item);
  end if;
  return coalesce((select s.uses from public.home_styles s where s.user_id = uid and s.group_id = gid), '{}'::jsonb);
end $$;

-- The TV's one button. On: the next of the five channels. Off: off. Returns what it shows now (0 is off).
create function public.switch_tv(expected_town uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; shown int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if not exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = 'tv') then
    raise exception 'You do not have a TV yet.';
  end if;
  insert into public.home_styles as s (user_id, group_id, tv_on, tv_channel) values (uid, gid, true, 1)
  on conflict (user_id, group_id) do update
    set tv_on = not s.tv_on, tv_channel = case when s.tv_on then s.tv_channel else s.tv_channel % 5 + 1 end
  returning case when s.tv_on then s.tv_channel else 0 end into shown;
  return shown;
end $$;

-- Every home in the caller's selected town: {resident id: {items: [oldest first], uses: {...}, tv: 0 to 5}}.
-- Anyone in the town can look inside anyone's home.
create function public.pn_home_states() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return '{}'::jsonb; end if;
  return coalesce((
    select jsonb_object_agg(m.user_id, jsonb_build_object('items', coalesce(f.items, '[]'::jsonb), 'uses', coalesce(s.uses, '{}'::jsonb),
        'tv', case when s.tv_on then s.tv_channel else 0 end))
    from public.town_memberships m
    left join (select h.user_id, jsonb_agg(h.item order by h.bought_at, h.item) as items from public.home_furniture h where h.group_id = gid group by h.user_id) f on f.user_id = m.user_id
    left join public.home_styles s on s.user_id = m.user_id and s.group_id = gid
    where m.group_id = gid and (f.items is not null or s.user_id is not null)), '{}'::jsonb);
end $$;

revoke execute on function public.pn_furniture_slot(text) from public, anon, authenticated;
revoke execute on function public.use_furniture(text, text, uuid), public.switch_tv(uuid), public.pn_home_states() from public, anon;
grant execute on function public.use_furniture(text, text, uuid), public.switch_tv(uuid), public.pn_home_states() to authenticated;

commit;
