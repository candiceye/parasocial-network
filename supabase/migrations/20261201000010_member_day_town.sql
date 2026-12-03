-- Read the displayed town, even when another tab selects a different town.
-- Keep the two-argument function for older clients.
begin;
create or replace function public.pn_member_day(member_id uuid, on_day date, town_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); t date:=public.pn_today(); gid uuid; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if on_day is null or on_day<public.pn_week_start(t) or on_day>t then
    raise exception 'Choose a past or current day this week.';
  end if;
  gid := town_id;
  if gid is null or not exists(select 1 from public.town_memberships m where m.user_id=uid and m.group_id=gid) then
    raise exception 'You are not in this town.';
  end if;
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

revoke execute on function public.pn_member_day(uuid,date,uuid) from public,anon;
grant execute on function public.pn_member_day(uuid,date,uuid) to authenticated;
commit;
