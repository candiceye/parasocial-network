-- Walls and floors are free for everyone: nothing to buy, anyone can put any of them up. Three more
-- pets: a wiener dog, a maltipoo and a tabby cat.
begin;

-- Mirrors shared/furniture.ts. Null for anything that is not in the shop; 0 for the free walls and floors.
create or replace function public.pn_furniture_price(item text) returns int
language sql immutable set search_path = '' as $$
  select case item
    when 'plant' then 2 when 'picture' then 2 when 'rug' then 3 when 'rug_check' then 4
    when 'lamp' then 3 when 'lamp_globe' then 4 when 'shelf' then 4 when 'bed' then 5
    when 'lamp_donut' then 5 when 'tank' then 6 when 'lamp_floor' then 8
    when 'sofa_curvy' then 12 when 'sofa_low' then 12 when 'sofa_cord' then 12
    when 'tv' then 12 when 'luigi' then 50
    when 'cat' then 8 when 'cat_black' then 8 when 'cat_grey' then 8 when 'cat_siamese' then 8 when 'cat_tabby' then 8
    when 'dog_golden' then 10 when 'dog_shepherd' then 10 when 'dog_brown' then 10
    when 'dog_wiener' then 10 when 'dog_maltipoo' then 10
    when 'wall_cream' then 0 when 'wall_sky' then 0 when 'wall_rose' then 0
    when 'wall_stripes' then 0 when 'wall_dots' then 0
    when 'floor_dark' then 0 when 'floor_tile' then 0 when 'floor_carpet' then 0 end
$$;

-- Put a thing out in its spot. Walls and floors need no buying; everything else must be yours.
-- A null item goes back to the default: the house's own wall, the wooden floor, or whichever one you bought last.
create or replace function public.use_furniture(slot text, item text, expected_town uuid) returns jsonb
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
    if slot not in ('wall', 'floor')
       and not exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = use_furniture.item) then
      raise exception 'You do not own that yet.';
    end if;
    insert into public.home_styles as s (user_id, group_id, uses) values (uid, gid, jsonb_build_object(slot, use_furniture.item))
    on conflict (user_id, group_id) do update set uses = s.uses || jsonb_build_object(slot, use_furniture.item);
  end if;
  return coalesce((select s.uses from public.home_styles s where s.user_id = uid and s.group_id = gid), '{}'::jsonb);
end $$;

commit;
