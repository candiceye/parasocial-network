-- Correct the practice seed's disconnected loops to Candice's requested cycle.
-- No assignment rows are deleted; ward keys and every other state table stay fixed.
begin;
set local lock_timeout='5s';
do $$
declare
  town constant uuid := '083a4d64-a14b-4100-be9a-8bcd9b26afb4';
  wk constant date := '2026-11-30';
  people uuid[]:=array['f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7','b49cbf3e-1e51-4b74-bc2c-b22924fd9a01','b49cbf3e-1e51-4b74-bc2c-b22924fd9a02','b49cbf3e-1e51-4b74-bc2c-b22924fd9a03','b49cbf3e-1e51-4b74-bc2c-b22924fd9a04']::uuid[];
  pattern text; tab text; snapshot jsonb:='{}'; current_rows jsonb; before_assignments jsonb;
begin
  perform 1 from public.groups where id=town and creator_id='f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7' and current_week=wk for update;
  if not found or public.pn_week_start(public.pn_today())<>wk then raise exception 'Expected Candice''s current Deerfield week'; end if;
  if (select count(*) from public.town_memberships where group_id=town)<>5
    or exists(select 1 from public.town_memberships where group_id=town and (user_id<>all(people) or leaving)) then
    raise exception 'Deerfield membership changed';
  end if;
  perform id from public.profiles where id=any(people) order by id for no key update;
  perform ward_id from public.ward_state where group_id=town and week_start=wk order by ward_id for update;
  lock table public.assignments in access exclusive mode;
  if (select count(*) from public.assignments where group_id=town and week_start=wk)<>5
    or exists(select 1 from public.assignments where group_id=town and week_start=wk and (ward_id<>all(people) or caretaker_id<>all(people))) then
    raise exception 'Deerfield assignments changed';
  end if;
  pattern:=array_to_string(people,'|')||'|'||town::text;
  foreach tab in array array['groups','town_memberships','profiles','habits','habit_logs','ward_state','meter_events','town_history','care_inventory','sign_inventory','bux_ledger','tomato_hits','tomato_receipts','care_receipts','sign_receipts','undo_receipts','billboard_receipts','daily_check_in_receipts','notification_log','town_billboards'] loop
    if to_regclass('public.'||tab) is null then continue; end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]'') from public.%I t where to_jsonb(t)::text ~ $1',tab) into current_rows using pattern;
    snapshot:=jsonb_set(snapshot,array[tab],current_rows);
  end loop;
  select jsonb_agg(to_jsonb(a)-'caretaker_id' order by ward_id) into before_assignments from public.assignments a where group_id=town and week_start=wk;
  alter table public.assignments drop constraint assignments_pkey;
  alter table public.assignments add constraint assignments_pkey primary key(group_id,week_start,caretaker_id) deferrable initially deferred;
  update public.assignments a set caretaker_id=p.caretaker
    from (values ('b49cbf3e-1e51-4b74-bc2c-b22924fd9a03'::uuid,'f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a03'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a04'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a04'::uuid),('f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'::uuid)) as p(ward,caretaker)
    where a.group_id=town and a.week_start=wk and a.ward_id=p.ward;
  set constraints public.assignments_pkey immediate;
  alter table public.assignments drop constraint assignments_pkey;
  alter table public.assignments add constraint assignments_pkey primary key(group_id,week_start,caretaker_id);

  if (select jsonb_agg(to_jsonb(a)-'caretaker_id' order by ward_id) from public.assignments a where group_id=town and week_start=wk) is distinct from before_assignments then
    raise exception 'An assignment field other than caretaker changed';
  end if;
  foreach tab in array array['groups','town_memberships','profiles','habits','habit_logs','ward_state','meter_events','town_history','care_inventory','sign_inventory','bux_ledger','tomato_hits','tomato_receipts','care_receipts','sign_receipts','undo_receipts','billboard_receipts','daily_check_in_receipts','notification_log','town_billboards'] loop
    if to_regclass('public.'||tab) is null then continue; end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]'') from public.%I t where to_jsonb(t)::text ~ $1',tab) into current_rows using pattern;
    if current_rows is distinct from snapshot->tab then raise exception 'Unexpected change to %',tab; end if;
  end loop;
end $$;
commit;
