-- Short codes are easier to read aloud and enter on a phone.
create or replace function public.pn_new_town_code() returns text
language plpgsql security definer set search_path = public as $$
declare alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        bytes bytea; code text; i int;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.groups where invite_code = code);
  end loop;
  return code;
end $$;

alter table public.groups alter column invite_code set default public.pn_new_town_code();

-- Replace the old long hex codes on existing towns.
do $$
declare town_id uuid; new_code text;
begin
  for town_id in select id from public.groups loop
    new_code := public.pn_new_town_code();
    update public.groups set invite_code = new_code where id = town_id;
  end loop;
end $$;

create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if (select group_id from public.profiles where id = uid) is not null then raise exception 'You are already in a town.'; end if;
  select id into gid from public.groups where invite_code = upper(btrim(code));
  if gid is null then raise exception 'That town code is not valid.'; end if;
  perform public.pn_join_locked(uid, gid);
  return gid;
end $$;
