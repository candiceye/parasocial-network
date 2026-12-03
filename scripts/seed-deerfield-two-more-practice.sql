-- Two additional practice residents requested by Candice on 2026-12-01.
-- Existing accounts and balances are untouched; assignments form one care cycle.
-- Deliberately scoped to her existing Deerfield and this game week.
-- Requires 20261201000006_practice_bux.sql. Replay preserves spent BUX,
-- meter changes and habits; no real credentials, identities or notifications.
begin;
do $$
declare
  town constant uuid := '083a4d64-a14b-4100-be9a-8bcd9b26afb4';
  host constant uuid := 'f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7';
  parker constant uuid := 'b49cbf3e-1e51-4b74-bc2c-b22924fd9a03';
  sunny constant uuid := 'b49cbf3e-1e51-4b74-bc2c-b22924fd9a04';
  wk constant date := '2026-11-30';
  resident record;
  balance int;
begin
  perform id from public.groups where id=town and creator_id=host and name='Deerfield'
    and current_week=wk for update;
  if not found or public.pn_week_start(public.pn_today())<>wk then
    raise exception 'This setup is only for Candice''s active Deerfield this week.';
  end if;
  if not exists(select 1 from public.town_memberships where user_id=host and group_id=town and not leaving)
 then
    raise exception 'Deerfield host membership changed; inspect before seeding.';
  end if;
  if exists(select 1 from public.town_memberships where group_id=town and user_id not in(host,parker,sunny,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'::uuid)) then
    raise exception 'An unexpected resident joined; inspect before seeding.';
  end if;
  if exists(select 1 from public.town_memberships where group_id=town and slot in(3,4) and user_id not in(parker,sunny)) then
    raise exception 'New practice slots are occupied.';
  end if;
  if exists(select 1 from auth.users where id in(parker,sunny)
    and raw_app_meta_data->>'practice_fixture' is distinct from 'deerfield-2026-12-01') then
    raise exception 'Practice account IDs already belong to other users.';
  end if;
  insert into auth.users(id,email,aud,role,encrypted_password,banned_until,created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
  values
    (parker,'parker.deerfield-practice@example.invalid','authenticated','authenticated',null,'infinity',now(),now(),
      '{"practice_fixture":"deerfield-2026-12-01"}','{"display_name":"Parker","pronouns":"they"}'),
    (sunny,'sunny.deerfield-practice@example.invalid','authenticated','authenticated',null,'infinity',now(),now(),
      '{"practice_fixture":"deerfield-2026-12-01"}','{"display_name":"Sunny","pronouns":"they"}')
    on conflict(id) do nothing;
  update public.profiles set look=case when id=parker then
    '{"hair":"Afro","hairColor":"#292635","skin":"#603c2e","hat":"None","outfit":"Gym tank","top":"#f9cf7e","bag":false,"facialHair":"None"}'::jsonb else
    '{"hair":"Long curls","hairColor":"#74548f","skin":"#dca889","hat":"None","outfit":"Horizontal stripe","top":"#f5abc9","bag":false,"facialHair":"None"}'::jsonb end
    where id in(parker,sunny) and look is null;
  insert into public.town_memberships(user_id,group_id,slot,reveal_seen_week)
    values(parker,town,3,wk),(sunny,town,4,wk) on conflict(user_id,group_id) do nothing;
  perform public.pn_activate_town(parker,town);
  perform public.pn_activate_town(sunny,town);
  insert into public.habits(id,user_id,name,starts_on,position) values
    ('ed898560-5dad-4c99-a598-e88cb3413301',parker,'Take a morning walk',public.pn_today(),0),
    ('ed898560-5dad-4c99-a598-e88cb3413302',parker,'Drink water',public.pn_today(),1),
    ('ed898560-5dad-4c99-a598-e88cb3413401',sunny,'Stretch for five minutes',public.pn_today(),0),
    ('ed898560-5dad-4c99-a598-e88cb3413402',sunny,'Read ten pages',public.pn_today(),1)
    on conflict(id) do nothing;
  -- Insert new ward keys first; the final step connects everyone in one cycle.
  insert into public.assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
    values(town,wk,public.pn_today(),parker,sunny),(town,wk,public.pn_today(),sunny,parker)
    on conflict(group_id,week_start,caretaker_id) do nothing;
  insert into public.ward_state(group_id,week_start,ward_id,clean,fed,splatted,drained_through)
    values(town,wk,parker,3,3,false,public.pn_today()),(town,wk,sunny,3,3,false,public.pn_today())
    on conflict(group_id,week_start,ward_id) do nothing;
  for resident in select p.id from public.profiles p join public.town_memberships m on m.user_id=p.id
    where m.group_id=town and p.id in(parker,sunny) order by p.id for no key update of p loop
    balance:=public.pn_total_dollars(resident.id);
    insert into public.bux_ledger(id,user_id,delta,reason,day)
      values(md5('deerfield-practice-2026-12-01:'||resident.id)::uuid,resident.id,greatest(0,20-balance),'practice_grant',public.pn_today())
      on conflict(id) do nothing;
  end loop;
  if (select count(*) from public.town_memberships where group_id=town)<>5
    or (select count(*) from public.assignments where group_id=town and week_start=wk)<>5 then
    raise exception 'Expected five active practice-town residents.';
  end if;
  alter table public.assignments drop constraint assignments_pkey;
  alter table public.assignments add constraint assignments_pkey primary key(group_id,week_start,caretaker_id) deferrable initially deferred;
  update public.assignments a set caretaker_id=p.caretaker
    from (values ('b49cbf3e-1e51-4b74-bc2c-b22924fd9a03'::uuid,'f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a03'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a04'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'::uuid),('b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a04'::uuid),('f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'::uuid,'b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'::uuid)) as p(ward,caretaker)
    where a.group_id=town and a.week_start=wk and a.ward_id=p.ward;
  set constraints public.assignments_pkey immediate;
  alter table public.assignments drop constraint assignments_pkey;
  alter table public.assignments add constraint assignments_pkey primary key(group_id,week_start,caretaker_id);
end $$;
commit;
