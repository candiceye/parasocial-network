-- New throws may target yourself, but never your current ward. Existing receipts replay unchanged.
create or replace function public.pn_tomato_action(request_id text, target_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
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
      select 1 from public.profiles p where p.id = target_id and p.group_id = town_id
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
end $$;

revoke execute on function public.pn_tomato_action(text,uuid) from public, anon, authenticated;
