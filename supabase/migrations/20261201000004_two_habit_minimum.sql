-- Require two to five habits in onboarding and weekly review.
begin;

create or replace function public.set_initial_habits(names text[]) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); clean text[];
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select coalesce(array_agg(btrim(x)), '{}') into clean from unnest(names) x where btrim(x) <> '';
  if coalesce(array_length(clean, 1), 0) < 2 or array_length(clean, 1) > 5 then raise exception 'Pick 2 to 5 habits.'; end if;
  if exists (select 1 from public.habits where user_id = uid and starts_on < t) then
    raise exception 'You already have habits. Change them in the Sunday review.';
  end if;
  delete from public.habits where user_id = uid;
  insert into public.habits (user_id, name, starts_on, position)
  select uid, left(n, 40), t, ord - 1 from unnest(clean) with ordinality as u(n, ord);
end $$;

-- Sunday review. items: [{"id": uuid, "action": "keep"|"change"|"drop", "name"?: text}, {"action": "add", "name": text}]
-- Applies next Monday. Running it again replaces the earlier review.
create or replace function public.submit_review(items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); nm date; it jsonb; act text; hid uuid; nme text; pos int := 0; kept int := 0;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  nm := public.pn_week_start(t) + 7;
  -- undo any earlier review for the same Monday
  delete from public.habits where user_id = uid and starts_on = nm;
  update public.habits set ends_on = null where user_id = uid and ends_on = nm;
  for it in select * from jsonb_array_elements(items) loop
    act := it->>'action'; nme := left(btrim(coalesce(it->>'name', '')), 40);
    if act = 'add' then
      if nme = '' then raise exception 'New habits need a name.'; end if;
      insert into public.habits (user_id, name, starts_on, position) values (uid, nme, nm, pos);
      pos := pos + 1; kept := kept + 1;
      continue;
    end if;
    hid := (it->>'id')::uuid;
    if not exists (select 1 from public.habits where id = hid and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) then
      raise exception 'Unknown habit.';
    end if;
    if act = 'keep' then
      update public.habits set position = pos where id = hid; pos := pos + 1; kept := kept + 1;
    elsif act = 'drop' then
      update public.habits set ends_on = nm where id = hid;
    elsif act = 'change' then
      if nme = '' then raise exception 'Changed habits need a name.'; end if;
      update public.habits set ends_on = nm where id = hid;
      insert into public.habits (user_id, name, starts_on, position) values (uid, nme, nm, pos);
      pos := pos + 1; kept := kept + 1;
    else
      raise exception 'Unknown action %', act;
    end if;
  end loop;
  if kept < 2 or kept > 5 then raise exception 'Keep 2 to 5 habits for next week.'; end if;
end $$;


commit;
