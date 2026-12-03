"""Migration09: real isolated Postgres, legacy preservation, permissions and races."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap,migrate,run_local
A,B,C,G,H=[f'00000000-0000-4000-8000-{i:012}' for i in range(1,6)]
def rid(i): return f'20000000-0000-4000-8000-{i:012}'
def exercise(env):
    sql=bootstrap(env);migrate(sql,upto='08_sign_inventory.sql')
    def day(d):sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")
    day('2026-11-24')
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b'),('{C}','c');
    insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','2026-11-23','2026-11-24');
    insert into groups(id,name,creator_id) values('{H}','Solo','{C}');
    update profiles set group_id='{G}',look='{{}}' where id in ('{A}','{B}');
    update profiles set group_id='{H}',look='{{}}' where id='{C}';
    insert into habits(user_id,name,starts_on,position) select id,'Habit '||i,'2026-11-01',i from profiles cross join generate_series(1,3)i;
    insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
      ('{G}','2026-11-23','2026-11-24','{A}','{B}'),('{G}','2026-11-23','2026-11-24','{B}','{A}');
    insert into bux_ledger(user_id,delta,reason) values('{A}',20,'undo');
    update ward_state set clean=1,fed=1,splatted=true where ward_id='{B}';""")
    habits={u:sql(f"select id from habits where user_id='{u}' order by position").splitlines() for u in [A,B,C]}
    def log(u,n,m='null'):return json.loads(sql(f"select log_habit('{habits[u][n]}',{m})",u))
    def balance(u=A):return int(sql(f"select pn_total_dollars('{u}')"))
    def state(u=B):return sql(f"select clean,fed,splatted from ward_state where ward_id='{u}' order by week_start desc limit 1")
    old=log(A,0,"'clean'"); assert old['improved']=='clean'
    sql(f"select write_billboard('{G}','KEEP ME','{rid(900)}')",A)
    before=(balance(),state(),sql('select message from town_billboards'),sql('select jsonb_agg(to_jsonb(l)) from habit_logs l'))
    migrate(sql,after='08_sign_inventory.sql')
    assert before==(balance(),state(),sql('select message from town_billboards'),sql('select jsonb_agg(to_jsonb(l)) from habit_logs l'))
    def undo(u,n,i):return json.loads(sql(f"select undo_habit('{habits[u][n]}',pn_today(),'{rid(i)}',(select created_at from habit_logs where habit_id='{habits[u][n]}' and day=pn_today()))",u))
    assert undo(A,0,901)['improved']=='clean' and state()=='1|1|f'
    b=balance();assert log(A,0)['dollars']==b+1 and state()=='1|1|f'
    assert not log(A,0)['changed'] and balance()==b+1
    assert undo(A,0,902)['bux_refunded']==1 and balance()==b and state()=='1|1|f'
    # Every new check, including full ward and no ward, pays exactly one.
    sql(f"update ward_state set clean=3,fed=3 where ward_id='{B}'")
    assert log(A,0)['dollars']==b+1 and log(C,0)['dollars']==1
    sql(f"select log_habit('{habits[A][1]}',false)",A,'Update the app')
    sql(f"select log_habit('{habits[B][0]}')",A,'not active')
    def buy(i,item='food',actor=A):return json.loads(sql(f"select buy_care('{item}','{rid(i)}')",actor))
    def use(i,item='food',actor=A,target=B,week='2026-11-23'):return json.loads(sql(f"select use_care('{item}','{target}','{week}','{rid(i)}')",actor))
    def qty(item='food',actor=A):return json.loads(sql('select pn_town()',actor))['me'][item]
    bought=buy(1);assert qty()==1
    assert buy(1)==bought and qty()==1
    sql(f"select use_care('food','{B}','2026-11-23','{rid(2)}')",A,'already full');assert qty()==1
    sql(f"select use_care('food','{A}','2026-11-23','{rid(2)}')",A,'current ward');assert qty()==1
    sql(f"update ward_state set clean=1,fed=1,splatted=true where ward_id='{B}'")
    used=use(2);assert qty()==0 and state()=='1|2|t'
    buy(3,'soap');use(4,'soap');assert state()=='2|2|f'
    buy(5);use(6);assert state()=='2|3|f'
    assert use(2)==used and qty()==0 and state()=='2|3|f' # durable after later uses
    sql(f"select use_care('soap','{B}','2026-11-23','{rid(2)}')",A,'already used')
    sql(f"select buy_care('food','{rid(2)}')",A,'already used')
    # Concurrency: same request once; distinct requests contend for final meter point.
    with ThreadPoolExecutor(2) as p:r=list(p.map(lambda _:buy(7,'soap'),range(2)))
    assert r[0]==r[1] and qty('soap')==1
    buy(8,'soap')
    def race(i):
        try:return use(i,'soap')
        except AssertionError as e:assert 'already full' in str(e);return 'full'
    with ThreadPoolExecutor(2) as p:r=list(p.map(race,[9,10]))
    assert r.count('full')==1 and qty('soap')==1 and state()=='3|3|f'
    sql(f"update ward_state set clean=1,fed=1,splatted=true where ward_id='{B}'")
    with ThreadPoolExecutor(2) as p:r=list(p.map(lambda _:use(11,'soap'),range(2)))
    assert r[0]==r[1] and qty('soap')==0 and state()=='2|1|f'
    sql(f"select buy_care('food','{rid(12)}')",B,'need 1 BUX')
    # One item, two available bars: exactly one concurrent use may consume it.
    buy(30);sql(f"update ward_state set fed=0 where ward_id='{B}'")
    def scarce(i):
        try:return use(i)
        except AssertionError as e:assert 'sack has none' in str(e);return 'empty'
    with ThreadPoolExecutor(2) as p:r=list(p.map(scarce,[31,32]))
    assert r.count('empty')==1 and qty()==0 and state()=='2|1|f'
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{B}',1,'undo')")
    def scarce_buy(i):
        try:return buy(i,actor=B)
        except AssertionError as e:assert 'need 1 BUX' in str(e);return 'poor'
    with ThreadPoolExecutor(2) as p:r=list(p.map(scarce_buy,[33,34]))
    assert r.count('poor')==1 and balance(B)==0 and qty(actor=B)==1
    # Leaving or changing towns cannot redirect a pending use; old receipts still replay.
    sql(f"delete from town_memberships where user_id='{A}' and group_id='{G}'");sql(f"update profiles set group_id='{H}',slot=null where id='{A}'")
    assert use(2)==used
    sql(f"select use_care('food','{B}','2026-11-23','{rid(35)}')",A,'new week')
    sql(f"delete from town_memberships where user_id='{A}' and group_id='{H}'");sql(f"update profiles set group_id='{G}',slot=null where id='{A}'")
    # Lazy day drain happens before full check: 3 becomes 2, item restores 3.
    buy(12);sql(f"update ward_state set fed=3 where ward_id='{B}'");day('2026-11-25');use(13);assert state()=='1|3|f'
    # Stale week may never touch last week's ward, even before cron rolls.
    buy(14);day('2026-11-30')
    sql(f"select use_care('food','{B}','2026-11-23','{rid(15)}')",A,'new week');assert qty()==1
    pairs=json.dumps([{'caretaker':A,'ward':B},{'caretaker':B,'ward':A}])
    sql(f"select pn_apply_week('{G}','2026-11-30','2026-11-30','{pairs}')")
    assert state()=='3|3|f'
    sql(f"select use_care('food','{B}','2026-11-23','{rid(15)}')",A,'week changed');assert qty()==1
    assert use(2)==used # historical success still replays after rollover
    # A real first game uses pn_apply_week (including self-care); no start overwrite.
    pairs=json.dumps([{'caretaker':C,'ward':C}])
    sql(f"select pn_apply_week('{H}','2026-11-30','2026-11-30','{pairs}')")
    assert state(C)=='2|2|f'
    log(C,0);assert state(C)=='2|2|f'
    buy(20,'food',C);use(21,'food',C,C,'2026-11-30');assert state(C)=='2|3|f'
    day('2026-12-07');sql(f"select pn_apply_week('{H}','2026-12-07','2026-12-07','{pairs}')");assert state(C)=='3|3|f'
    # Privacy and helper ACLs; care actor comes from source_id, not ward or receipt.
    town=json.loads(sql('select pn_town()',A));assert all(m['dollars'] is None for m in town['members'] if m['id']!=A)
    assert all('food' not in m and 'soap' not in m for m in town['members'])
    events=json.loads(sql('select pn_history()',A))['events'];assert any(e['kind']=='care' and e['actor_id']==A for e in events)
    for role in ['anon','authenticated']:
        for table in ['care_inventory','care_receipts']:
            sql(f'set role {role}; select * from {table}',fails='permission denied')
            sql(f'set role {role}; delete from {table}',fails='permission denied')
        sql(f"set role {role}; select pn_care_action('food',null,null,'{rid(99)}')",fails='permission denied')
        sql(f'set role {role}; select pn_ward_state_init()',fails='permission denied')
    sql(f"set role anon; select buy_care('food','{rid(99)}')",fails='permission denied')
    sql(f"set role authenticated; select buy_care('food','{rid(99)}')",fails='Not signed in')
    print('PASS: migration preservation, legacy/new undo, full/no-ward reward, durable retries, atomic purchases/uses, concurrency, full meters, target/week validation, day drain, soap splat, start2/2 and Monday3/3, privacy/ACLs/history actor')
if __name__=='__main__':run_local(exercise)
