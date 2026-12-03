-- Hardening for the town hand-off (review findings):
-- 1. Lock the town first, then lock and re-check the heir, so a resident who moves out at the
--    same moment can never inherit the town.
-- 2. When the owner moves out and nobody is left, close the empty town instead of leaving a
--    live invite link to a town nobody can manage.
-- 3. pn_hand_on_account lets /api/delete-account hand the town on (town lock first) before the
--    auth user is deleted, so deletion never waits on a town lock while holding the user row
--    (which could deadlock with a Monday rollover). The delete trigger stays as a safety net.

create or replace function public.pn_pass_town_on(gid uuid, old_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare heir uuid;
begin
  perform 1 from public.groups g where g.id = gid and g.creator_id = old_owner for update;
  if not found then return; end if;
  loop
    select p.id into heir from public.profiles p
     where p.group_id = gid and p.id <> old_owner
     order by p.leaving, p.slot nulls last, p.created_at, p.id
     limit 1;
    exit when heir is null;
    -- Someone moving out right now holds their row; wait, then make sure they still live here.
    perform 1 from public.profiles p where p.id = heir and p.group_id = gid for update;
    exit when found;
    heir := null;
  end loop;
  if heir is not null then
    update public.groups set creator_id = heir where id = gid;
  elsif (select p.group_id from public.profiles p where p.id = old_owner) is distinct from gid then
    -- The owner has moved out and nobody lives here any more.
    delete from public.groups where id = gid;
  end if;
end $$;

create function public.pn_hand_on_account(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  for gid in select g.id from public.groups g where g.creator_id = uid order by g.id loop
    perform public.pn_pass_town_on(gid, uid);
  end loop;
end $$;

revoke execute on function public.pn_pass_town_on(uuid, uuid), public.pn_hand_on_account(uuid) from public, anon, authenticated;
grant execute on function public.pn_hand_on_account(uuid) to service_role;
