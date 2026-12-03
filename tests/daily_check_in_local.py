"""Migration10: isolated PostgreSQL, real locks/accounting and no production access."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

A, B, C, G = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 5)]
def rid(i): return f'30000000-0000-4000-8000-{i:012}'

def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto='09_care_inventory.sql')
    # Preserve the production day expression, replacing only its clock for the fixture.
    day_definition = sql("select pg_get_functiondef('pn_today()'::regprocedure)")
    def at(instant): sql(day_definition.replace('now()', f"timestamptz '{instant}'"))
    at('2026-11-26 02:59:59-08')
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b');
      insert into groups(id,name,creator_id) values('{G}','Waiting','{A}');
      update profiles set group_id='{G}',look='{{}}' where id in ('{A}','{B}');
      insert into bux_ledger(user_id,delta,reason) values('{A}',9,'undo'),('{B}',-3,'undo');
      insert into habits(user_id,name,position,starts_on) values('{A}','Walk',0,'2026-11-01');""")
    sql(f"select buy_care('food','{rid(900)}')", A)
    def balance(actor=A): return int(sql(f"select pn_total_dollars('{actor}')"))
    def snapshot():
        return [sql(f'select coalesce(jsonb_agg(to_jsonb(x)),\'[]\') from {t} x') for t in
                ['bux_ledger', 'habit_logs', 'town_history', 'care_inventory', 'care_receipts', 'tomato_receipts']]
    before = snapshot()
    migrate(sql, after='09_care_inventory.sql', upto='10_daily_check_in.sql')
    assert snapshot() == before and balance() == 8 and balance(B) == -3
    assert sql('select count(*) from daily_check_in_receipts') == '0'

    def claim(actor, i, day='2026-11-25'):
        return json.loads(sql(f"select daily_check_in('{actor}','{day}','{rid(i)}')", actor))
    first = claim(A, 1)
    assert first['awarded'] and first['dollars'] == 9 and balance() == 9
    assert claim(A, 1) == first  # lost-response retry
    assert not claim(A, 2)['awarded'] and balance() == 9
    assert claim(B, 1)['dollars'] == -2  # same ID is scoped to the authenticated actor
    assert snapshot()[1:] == before[1:]  # no public History, habit or sales side effects
    # Fresh signup has no separate starter grant. Its first check-in is its 1 BUX.
    sql(f"insert into auth.users(id,email) values('{C}','new-player')")
    assert balance(C) == 0
    assert claim(C, 3)['dollars'] == 1 and balance(C) == 1
    assert not claim(C, 4)['awarded'] and balance(C) == 1
    sql(f"update profiles set look='{{}}' where id='{C}'; insert into habits(user_id,name,position,starts_on) values('{C}','Walk',0,'2026-11-01')")
    new_group = sql("select create_group('Solo')", C)
    pairs = json.dumps([{'caretaker': C, 'ward': C}])
    sql(f"select pn_apply_week('{new_group}','2026-11-23','2026-11-25','{pairs}')")
    assert not claim(C, 5)['awarded'] and balance(C) == 1

    # 3am creates exactly the next day. Old successful receipt replays, old uncertain
    # requests cannot claim today, and even a successful ID cannot change its day.
    at('2026-11-26 03:00:00-08')
    assert sql('select pn_today()') == '2026-11-26'
    assert claim(A, 1) == first and balance() == 9
    assert claim(A, 6)['status'] == 'stale' and balance() == 9
    assert claim(A, 7, '2026-11-27')['status'] == 'stale'
    sql(f"select daily_check_in('{A}','2026-11-26','{rid(1)}')", A, 'already used')
    assert claim(C, 8, '2026-11-26')['dollars'] == 2
    assert not claim(C, 9, '2026-11-26')['awarded'] and balance(C) == 2
    # Distinct-tab requests: only the winner gets an award receipt.
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda i: claim(A, i, '2026-11-26'), range(10, 14)))
    assert sum(r['awarded'] for r in results) == 1 and balance() == 10
    # Identical requests can both recover the same award, but only one ledger credit.
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(lambda _: claim(B, 14, '2026-11-26'), range(3)))
    assert all(r == results[0] for r in results) and balance(B) == -1
    assert sql("select count(*) from bux_ledger where reason='daily_check_in'") == '6'

    # Concurrent spending and checking in use the same profile accounting lock.
    at('2026-11-27 03:00:00-08')
    with ThreadPoolExecutor(2) as pool:
        reward = pool.submit(claim, A, 15, '2026-11-27')
        purchase = pool.submit(sql, f"select buy_care('soap','{rid(16)}')", A)
        assert reward.result()['awarded']; purchase.result()
    assert balance() == 10
    town = json.loads(sql('select pn_town()', A))
    assert next(m for m in town['members'] if m['id'] == A)['dollars'] == 10
    assert next(m for m in town['members'] if m['id'] == B)['dollars'] is None
    # Caller cannot claim for, or read, another account.
    sql(f"select daily_check_in('{B}',pn_today(),'{rid(17)}')", A, 'account changed')
    for role in ['anon', 'authenticated']:
        for table in ['daily_check_in_receipts', 'bux_ledger']:
            for verb in ['select * from', 'delete from']:
                sql(f'set role {role}; {verb} {table}', fails='permission denied')
        sql(f"set role {role}; insert into daily_check_in_receipts values('{A}',pn_today(),'{rid(18)}','{{}}')", fails='permission denied')
        sql(f"set role {role}; insert into bux_ledger(user_id,delta,reason) values('{A}',1,'daily_check_in')", fails='permission denied')
    sql(f"set role anon; select daily_check_in('{A}',pn_today(),'{rid(19)}')", fails='permission denied')
    sql(f"set role authenticated; select daily_check_in('{A}',pn_today(),'{rid(19)}')", fails='Not signed in')
    sql(f"select daily_check_in('{A}',null,'{rid(19)}')", A, 'Missing')
    sql(f"select daily_check_in('{A}',pn_today(),null)", A, 'Missing')
    assert sql("select relrowsecurity from pg_class where oid='daily_check_in_receipts'::regclass") == 't'
    # Missing profile does not create a ledger entry.
    sql(f"delete from profiles where id='{B}'")
    sql(f"select daily_check_in('{B}',pn_today(),'{rid(19)}')", B, 'profile is missing')
    print('PASS: unchanged balances/history/sales, first signup = 1, repeat/start = 0, next day +1, 3am boundary, stale/future claims, durable retries, concurrent claims/spending, private receipts/ledger, account isolation and permissions')

if __name__ == '__main__': run_local(exercise)
