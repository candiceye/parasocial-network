-- Creator-only town management. Account data and purchase receipts outlive towns.
-- No group FK: this private receipt must survive the deletion it certifies.
create table public.disbanded_towns (
  town_id uuid primary key,
  creator_id uuid not null references auth.users on delete cascade,
  confirmed_name text not null,
  disbanded_at timestamptz not null default now()
);
alter table public.disbanded_towns enable row level security;
revoke all on public.disbanded_towns from public, anon, authenticated;
grant all on public.disbanded_towns to service_role;

create function public.rename_town(town_id uuid, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g public.groups; gid uuid;
  clean_name text := regexp_replace(new_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into g from public.groups where id = town_id for no key update;
  if not found or g.creator_id <> uid then raise exception 'Only the current town creator can rename this town.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 40 then
    raise exception 'Choose a town name of 1 to 40 characters.';
  end if;
  update public.groups set name = clean_name where id = town_id;
end $$;

create function public.disband_town(town_id uuid, confirmed_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g public.groups; gid uuid;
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
  perform p.id from public.profiles p where p.group_id = town_id order by p.id for no key update;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if confirmed_name is distinct from g.name then raise exception 'Type the current town name exactly to disband it.'; end if;
  -- Drains lock state before inserting history/meter events. Let them finish
  -- before DELETE upgrades the town lock and cascades through assignments.
  perform w.ward_id from public.ward_state w where w.group_id = town_id
    order by w.week_start, w.ward_id for update;
  insert into public.disbanded_towns(town_id, creator_id, confirmed_name) values(town_id, uid, g.name);
  update public.profiles set group_id = null, slot = null, reveal_seen_week = null, leaving = false
    where group_id = town_id;
  -- Cascades: assignments -> ward_state/meter_events; town_history; billboard.
  -- BUX = habit_logs.bux + bux_ledger.delta - tomato purchases. None of those,
  -- nor account inventories/receipts (including old billboard receipts), has
  -- a cascading group FK. Do not delete or rewrite any of them.
  delete from public.groups where id = town_id;
end $$;

revoke execute on function public.rename_town(uuid, text), public.disband_town(uuid, text) from public, anon;
grant execute on function public.rename_town(uuid, text), public.disband_town(uuid, text) to authenticated;

-- An invite can resolve just before disband wins the town lock. Fail cleanly
-- instead of proceeding with a vanished town and failing a profile FK later.
create or replace function public.pn_join_locked(uid uuid, gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare free_slot int; n int;
begin
  perform 1 from public.groups where id = gid for update;
  if not found then raise exception 'That invite link is not valid.'; end if;
  select count(*) into n from public.profiles where group_id = gid;
  if n >= 12 then raise exception 'This group is full (12 people).'; end if;
  select s into free_slot from generate_series(0, 11) s
   where s not in (select slot from public.profiles where group_id = gid and slot is not null)
   order by s limit 1;
  update public.profiles set group_id = gid, slot = free_slot, leaving = false where id = uid;
end $$;
