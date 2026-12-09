"""Migration11 preserves old receipts while every new undo changes BUX by exactly -1."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

A, B, G = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 4)]
def rid(i): return f'40000000-0000-4000-8000-{i:012}'

def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto='10_daily_check_in.sql')
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-11-26'$$")
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b');
      insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','2026-11-23','2026-11-23');
      update profiles set group_id='{G}',look='{{}}' where id in ('{A}','{B}');
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
        ('{G}','2026-11-23','2026-11-26','{A}','{B}'),('{G}','2026-11-23','2026-11-26','{B}','{A}');
      insert into habits(user_id,name,position,starts_on) select id,'Habit '||i,i,'2026-11-01' from profiles cross join generate_series(0,2)i;
      insert into bux_ledger(user_id,delta,reason) values('{A}',7,'undo');""")
    habit = sql(f"select id from habits where user_id='{A}' order by position limit 1")
    other = sql(f"select id from habits where user_id='{B}' order by position limit 1")
    def balance(): return int(sql(f"select pn_total_dollars('{A}')"))
    def version(): return sql(f"select created_at from habit_logs where habit_id='{habit}' and day=pn_today()")
    def log(): return json.loads(sql(f"select log_habit('{habit}')", A))
    def undo(i, stamp=None):
        stamp = stamp or version()
        return json.loads(sql(f"select undo_habit('{habit}',pn_today(),'{rid(i)}','{stamp}')", A))
    log(); old_stamp = version(); old = undo(1, old_stamp)
    assert old['dollars_before'] - old['dollars'] == 2
    before = [balance(), sql('select jsonb_agg(to_jsonb(r)) from undo_receipts r'), sql('select jsonb_agg(to_jsonb(l)) from bux_ledger l'), sql('select jsonb_agg(to_jsonb(h)) from town_history h')]
    migrate(sql, after='10_daily_check_in.sql')
    assert before == [balance(), sql('select jsonb_agg(to_jsonb(r)) from undo_receipts r'), sql('select jsonb_agg(to_jsonb(l)) from bux_ledger l'), sql('select jsonb_agg(to_jsonb(h)) from town_history h')]
    assert undo(1, old_stamp) == old
    log(); stamp = version(); start = balance(); result = undo(2, stamp)
    assert result['dollars_before'] == start and result['dollars'] == start - 1 and balance() == start - 1
    assert undo(2, stamp) == result and balance() == start - 1
    assert undo(3, stamp) == {'changed': False} and balance() == start - 1
    # A new check cannot be removed by a delayed old request or a stale exact version.
    log(); current = balance()
    assert undo(2, stamp) == result and balance() == current and version() != stamp
    sql(f"select undo_habit('{habit}',pn_today(),'{rid(4)}','{stamp}')", A, 'habit changed')
    sql(f"select undo_habit('{other}',pn_today(),'{rid(2)}','{stamp}')", A, 'already used')
    assert balance() == current
    # Identical and distinct concurrent undo requests both debit once.
    current_stamp = version()
    with ThreadPoolExecutor(3) as pool: results = list(pool.map(lambda _: undo(5, current_stamp), range(3)))
    assert all(r == results[0] for r in results) and balance() == current - 1
    log(); current_stamp = version(); current = balance()
    with ThreadPoolExecutor(2) as pool: results = list(pool.map(lambda i: undo(i, current_stamp), [6, 7]))
    assert sum(r['changed'] for r in results) == 1 and balance() == current - 1
    # Arbitrarily many current +1 checks and -1 undos cannot mint currency.
    current = balance()
    for i in range(10, 20): log(); undo(i)
    assert balance() == current
    # Legacy zero-reward meter check still loses just one, and the meter/splat rules remain.
    log()
    sql(f"update habit_logs set bux=0,improves='clean' where habit_id='{habit}'; update ward_state set clean=1,fed=2,splatted=false where ward_id='{B}'")
    current = balance(); result = undo(20)
    assert balance() == current - 1 and result['improved'] == 'clean'
    assert sql(f"select clean,fed,splatted from ward_state where ward_id='{B}'") == '0|2|f'
    # Production only permits 0/1 BUX logs. Relax that constraint in this isolated
    # fixture solely to prove the accounting formula handles a legacy 2 BUX log.
    sql('alter table habit_logs drop constraint habit_logs_bux_check')
    log(); sql(f"update habit_logs set bux=2 where habit_id='{habit}'")
    current = balance(); assert undo(21)['bux_refunded'] == 2 and balance() == current - 1
    # Negative balances, old-day ownership and permission protections remain.
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{A}',{-balance()},'undo')")
    log(); sql(f"update habit_logs set bux=0 where habit_id='{habit}'")
    assert undo(22)['dollars'] == -1 and balance() == -1
    log(); stamp = version()
    sql(f"select undo_habit('{habit}','2026-11-18','{rid(23)}','{stamp}')", A, 'Only the last 7 days')
    sql(f"select undo_habit('{habit}',pn_today(),'{rid(23)}','{stamp}')", B, 'not yours')
    sql(f"set role anon; select undo_habit('{habit}')", fails='permission denied')
    events = json.loads(sql('select pn_history()', A))['events']
    assert any(e['kind'] == 'undo' and e['actor_id'] == A for e in events)
    print('PASS: migration/old receipts preserved, exact -1 for reward0/1/2, negative balance, retry/version safety, concurrent undo, no recheck minting, meter/splat/history and permissions')

if __name__ == '__main__': run_local(exercise)
