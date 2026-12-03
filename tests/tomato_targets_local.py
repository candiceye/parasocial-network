"""Current tomato targeting rule, tested in isolated PostgreSQL."""
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local
A,B,C,D,G,H=[f'00000000-0000-4000-8000-{i:012}' for i in range(1,7)]
def exercise(env):
    sql=bootstrap(env);migrate(sql,upto='11_undo_net_one.sql')
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-11-24'$$")
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b'),('{C}','c'),('{D}','d');
    insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','2026-11-23','2026-11-24'),('{H}','Other','{D}','2026-11-23','2026-11-24');
    update profiles set group_id='{G}' where id in ('{A}','{B}','{C}');
    update profiles set group_id='{H}' where id='{D}';
    insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
      ('{G}','2026-11-23','2026-11-24','{A}','{B}'),('{G}','2026-11-23','2026-11-24','{B}','{C}'),('{G}','2026-11-23','2026-11-24','{C}','{A}');
    insert into bux_ledger(user_id,delta,reason) values('{A}',20,'undo');""")
    for i in range(6):sql(f"select buy_tomato('buy{i}')",A)
    # A pre-migration success must remain replayable without applying its effect again.
    sql(f"select throw_tomato('{B}','legacy')",A)
    sql('update ward_state set clean=3,fed=3,splatted=false')
    before=sql("select jsonb_agg(to_jsonb(r)) from tomato_receipts r")
    migrate(sql,after='11_undo_net_one.sql')
    assert before==sql("select jsonb_agg(to_jsonb(r)) from tomato_receipts r")
    def qty():return int(sql(f"select pn_tomatoes('{A}')"))
    def meter(u):return sql(f"select clean,splatted from ward_state where ward_id='{u}' order by week_start desc limit 1")
    def toss(u,key):return sql(f"select throw_tomato('{u}','{key}')",A)
    q=qty()
    assert toss(B,'legacy')=='t' and qty()==q and meter(B)=='3|f'
    sql(f"select throw_tomato('{B}','own-ward')",A,'own ward')
    assert qty()==q and meter(B)=='3|f'
    sql(f"select throw_tomato('{D}','foreign')",A,'member of your town')
    # Self is allowed; identical concurrent retries spend once and change one bar.
    with ThreadPoolExecutor(2) as pool:r=list(pool.map(lambda _:toss(A,'self'),range(2)))
    assert r==['t','t'] and qty()==q-1 and meter(A)=='2|t'
    assert toss(A,'already')=='f' and qty()==q-1
    assert toss(C,'other')=='t' and qty()==q-2 and meter(C)=='2|t'
    sql(f"select throw_tomato('{C}','self')",A,'already used')
    sql(f"select throw_tomato('{A}','noauth')",fails='Not signed in')
    assert sql("select has_function_privilege('authenticated','public.pn_tomato_action(text,uuid)','execute')")=='f'
    assert sql("select has_function_privilege('anon','public.throw_tomato(uuid,text)','execute')")=='f'
    # A new ring changes which resident is protected; solo self-ward stays protected.
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-11-30'$$")
    sql(f"""insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
    ('{G}','2026-11-30','2026-11-30','{A}','{C}'),('{G}','2026-11-30','2026-11-30','{B}','{A}'),('{G}','2026-11-30','2026-11-30','{C}','{B}');
    update groups set current_week='2026-11-30' where id='{G}';""")
    sql(f"select throw_tomato('{C}','newward')",A,'own ward')
    assert toss(B,'formerward')=='t'
    sql(f"""insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values ('{H}','2026-11-30','2026-11-30','{D}','{D}');update groups set current_week='2026-11-30' where id='{H}';""")
    sql(f"select throw_tomato('{D}','solo')",D,'own ward')
    print('PASS: self/other allowed, own ward blocked, old receipts, no extra consumption, concurrent retry, rollover and solo ward, permissions')
if __name__=='__main__':run_local(exercise)
