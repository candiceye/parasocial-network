"""Single weekly cycle validation and lossless correction of practice assignments."""
import json
from pathlib import Path
from local_postgres import bootstrap, migrate, run_local
ROOT=Path(__file__).resolve().parents[1]
G='083a4d64-a14b-4100-be9a-8bcd9b26afb4'; C='f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'
J,R,P,S=[f'b49cbf3e-1e51-4b74-bc2c-b22924fd9a0{i}' for i in range(1,5)]
def pairs(people): return [{'caretaker':x,'ward':people[(i+1)%len(people)]} for i,x in enumerate(people)]
def exercise(env):
 sql=bootstrap(env);migrate(sql)
 sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-01'$$")
 people=[f'10000000-0000-4000-8000-{i:012}' for i in range(12)]
 for p in people:
  sql(f"insert into auth.users(id,email) values('{p}','{p}@example.invalid'); update profiles set look='{{}}' where id='{p}'; insert into habits(user_id,name,starts_on,position) values('{p}','Walk','2026-11-30',0),('{p}','Read','2026-11-30',1)")
 for n in range(1,13):
  gid=f'20000000-0000-4000-8000-{n:012}';ids=people[:n]
  sql(f"insert into groups(id,name,creator_id) values('{gid}','Test {n}','{ids[0]}')")
  for i,p in enumerate(ids): sql(f"insert into town_memberships(user_id,group_id,slot) values('{p}','{gid}',{i})")
  if n>2:
   bad=pairs(ids[:2])+pairs(ids[2:])
   sql(f"select pn_apply_week('{gid}','2026-11-30','2026-12-01','{json.dumps(bad)}')",fails='one cycle')
   assert sql(f"select count(*) from assignments where group_id='{gid}'")=='0'
  assert sql(f"select pn_apply_week('{gid}','2026-11-30','2026-12-01','{json.dumps(pairs(ids))}')")=='t'
  assert sql(f"select pn_apply_week('{gid}','2026-12-07','2026-12-07','{json.dumps(pairs(ids[::-1]))}')")=='t'
  assert sql(f"select count(*) from assignments where group_id='{gid}' and week_start='2026-12-07'")==str(n)
 # Original bad practice fixtures, then correction, then replay of fixed fixture scripts.
 sql("alter table auth.users add column aud text,add column role text,add column encrypted_password text,add column banned_until timestamptz,add column created_at timestamptz,add column updated_at timestamptz,add column raw_app_meta_data jsonb")
 sql(f"insert into auth.users(id,email,raw_user_meta_data) values('{C}','host@example.invalid','{{\"display_name\":\"Candice\"}}'); insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Deerfield','{C}','2026-11-30','2026-12-01'); update profiles set group_id='{G}',slot=0,look='{{}}' where id='{C}'; insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values('{G}','2026-11-30','2026-12-01','{C}','{C}')")
 seeds=[(ROOT/f'scripts/{f}').read_text() for f in ['seed-deerfield-practice.sql','seed-deerfield-two-more-practice.sql']]
 for seed in seeds:
  legacy_seed=seed[:seed.index('  alter table public.assignments drop constraint assignments_pkey;')]+'end $$;commit;'
  sql(legacy_seed)
 sql(f"update ward_state set clean=1,fed=2,splatted=true where group_id='{G}' and ward_id='{J}';insert into care_inventory(user_id,item,quantity) values('{C}','soap',2)")
 states=sql(f"select jsonb_agg(to_jsonb(w) order by ward_id) from ward_state w where group_id='{G}'")
 balances=sql(f"select jsonb_agg(pn_total_dollars(p.id) order by id) from profiles p where id in('{C}','{J}','{R}','{P}','{S}')")
 repair=(ROOT/'scripts/repair-deerfield-single-cycle.sql').read_text();sql(repair)
 actual=json.loads(sql(f"select jsonb_object_agg(caretaker_id,ward_id) from assignments where group_id='{G}'"));expected={x['caretaker']:x['ward'] for x in pairs([C,P,J,S,R])};assert actual==expected
 assert states==sql(f"select jsonb_agg(to_jsonb(w) order by ward_id) from ward_state w where group_id='{G}'")
 assert balances==sql(f"select jsonb_agg(pn_total_dollars(p.id) order by id) from profiles p where id in('{C}','{J}','{R}','{P}','{S}')")
 assert sql("select condeferrable from pg_constraint where conname='assignments_pkey'")=='f'
 sql(repair);sql(seeds[1]);assert states==sql(f"select jsonb_agg(to_jsonb(w) order by ward_id) from ward_state w where group_id='{G}'")
 print('PASS: SQL accepts 1–12-person cycles and rollover, rejects disconnected pairs, practice repair preserves exact state and immediate PK, replay is safe.')
if __name__=='__main__':run_local(exercise)
