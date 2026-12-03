"""Scoped, replay-safe practice residents and BUX top-ups."""
import json
from pathlib import Path
from local_postgres import bootstrap, migrate, run_local
ROOT=Path(__file__).resolve().parents[1]
G='083a4d64-a14b-4100-be9a-8bcd9b26afb4'
A='f1c3c5cb-554d-4631-ab8d-8b45ecfa9aa7'
B='b49cbf3e-1e51-4b74-bc2c-b22924fd9a01'
C='b49cbf3e-1e51-4b74-bc2c-b22924fd9a02'
def exercise(env):
    sql=bootstrap(env);migrate(sql)
    sql("alter table auth.users add column aud text,add column role text,add column encrypted_password text,add column banned_until timestamptz,add column created_at timestamptz,add column updated_at timestamptz,add column raw_app_meta_data jsonb")
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-01'$$")
    sql(f"insert into auth.users(id,email,raw_user_meta_data) values('{A}','host@example.invalid','{{\"display_name\":\"Candice\"}}'); insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Deerfield','{A}','2026-11-30','2026-12-01'); update profiles set group_id='{G}',slot=0 where id='{A}';insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values('{G}','2026-11-30','2026-12-01','{A}','{A}');insert into ward_state(group_id,week_start,ward_id,drained_through) values('{G}','2026-11-30','{A}','2026-12-01') on conflict do nothing;insert into bux_ledger(user_id,delta,reason) values('{A}',4,'daily_check_in')")
    seed=(ROOT/'scripts/seed-deerfield-practice.sql').read_text();sql(seed)
    assert sql('select count(*) from town_memberships')=='3'
    assert sql("select count(*) from auth.users where banned_until='infinity' and encrypted_password is null")=='2'
    assert sql("select count(*) from habits")=='4'
    assert sql('select count(*) from assignments')=='3'
    assert sql('select count(*) from ward_state')=='3'
    assert sql("select count(*) from profiles p where pn_total_dollars(p.id)=20")=='3'
    town=json.loads(sql('select pn_town()',A));assert len(town['members'])==3 and all(m['in_ring'] for m in town['members'])
    assert {m['id']:m['ward_id'] for m in town['members']}=={A:B,B:C,C:A}
    for i,target in enumerate((C,)):
        sql(f"select buy_tomato('practice-buy-{i}')",A)
        assert sql(f"select throw_tomato('{target}','practice-throw-{i}')",A)=='t'
    assert sql(f"select pn_total_dollars('{A}')")=='18'
    sql(seed)
    assert sql(f"select pn_total_dollars('{A}')")=='18'
    assert sql("select count(*) from bux_ledger where reason='practice_grant'")=='3'
    assert sql("select count(*) from ward_state where splatted")=='1'
    assert sql('select count(*) from habits')=='4'
    assert sql("select count(*) from tomato_receipts")=='2'
    print('PASS: 2 banned fake accounts, one three-person cycle, 20 BUX each, eligible throw works, replay preserves spending/splats/receipts/habits and cycle.')
if __name__=='__main__':run_local(exercise)
