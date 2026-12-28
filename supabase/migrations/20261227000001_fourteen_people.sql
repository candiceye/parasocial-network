-- A town holds up to 14 people (was 12): two more homes, slots 12 and 13.
begin;

alter table public.town_memberships drop constraint town_memberships_slot_check;
alter table public.town_memberships add constraint town_memberships_slot_check check (slot between 0 and 13);
alter table public.profiles drop constraint profiles_slot_check;
alter table public.profiles add constraint profiles_slot_check check (slot between 0 and 13);

create or replace function public.pn_free_slot(gid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select s from generate_series(0,13) s
  where not exists(select 1 from public.town_memberships m where m.group_id=gid and m.slot=s)
  order by s limit 1
$$;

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
  if (select count(*) from public.town_memberships where group_id=gid)>=14 then
    raise exception 'This town is full (14 people).';
  end if;
  select s into free_slot from generate_series(0,13) s
    where not exists(select 1 from public.town_memberships m where m.group_id=gid and m.slot=s)
    order by s limit 1;
  insert into public.town_memberships(user_id,group_id,slot) values(uid,gid,free_slot);
  perform public.pn_activate_town(uid,gid);
end $$;

commit;
