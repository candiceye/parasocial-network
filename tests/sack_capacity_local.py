"""The 30-slot sack is atomic across item types and preserves prior stock/receipts."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

U = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 6)]
A, B = U[:2]
FULL = 'Your sack is full. Use an item to make room.'
def rid(n): return f'30000000-0000-4000-8000-{n:012}'


def exercise(env):
    env['PGOPTIONS'] = '-c statement_timeout=8000 -c deadlock_timeout=200ms'
    sql = bootstrap(env)
    migrate(sql, upto='04_two_habit_minimum.sql')
    for i, uid in enumerate(U):
        sql(f"insert into auth.users(id,email) values('{uid}','sack{i}@example.invalid')")
        sql(f"update profiles set look='{{}}' where id='{uid}'")
        sql("select set_initial_habits(array['Walk','Read'])", uid)
    town = sql("select create_group('Sack town')", A)
    code = sql(f"select invite_code from groups where id='{town}'")
    for uid in U[1:]: sql(f"select join_group('{code}')", uid)
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{A}',200,'undo')")
    pairs = json.dumps([{'caretaker': uid, 'ward': U[(i+1)%len(U)]} for i, uid in enumerate(U)])
    sql(f"select pn_apply_week('{town}',pn_week_start(pn_today()),pn_today(),'{pairs}')")
    wk = sql('select pn_week_start(pn_today())')
    sql(f"update ward_state set clean=1,fed=0,drained_through=pn_today() where group_id='{town}'")
    sql(f"insert into care_inventory values('{A}','food',30),('{A}','soap',1)")
    sql(f"insert into sign_inventory values('{A}',1)")
    sql(f"insert into tomato_receipts values('{A}','old-tomato','buy',null)")
    def me(): return json.loads(sql('select pn_town()', A))['me']
    def stock():
        m = me(); return tuple(m[k] for k in ['food','soap','tomatoes','signs'])
    def count(): return int(sql(f"select pn_sack_count('{A}')"))
    def balance(): return int(sql(f"select pn_total_dollars('{A}')"))
    def receipts():
        return sql(f"select (select count(*) from care_receipts where user_id='{A}')+(select count(*) from sign_receipts where user_id='{A}')+(select count(*) from tomato_receipts where actor_id='{A}')")
    before = stock(), balance()
    migrate(sql, after='04_two_habit_minimum.sql')
    assert (stock(), balance()) == before and count() == 33
    def buy(kind, n, fails=None):
        q = f"select buy_tomato('{rid(n)}')" if kind == 'tomato' else f"select buy_sign('{rid(n)}')" if kind == 'marker' else f"select buy_care('{kind}','{rid(n)}')"
        return sql(q, A, fails=fails)
    for i, kind in enumerate(['food','soap','tomato','marker']): buy(kind, i+1, FULL)
    assert (stock(), balance()) == before and receipts() == '1'
    # Previously owned items remain usable above the limit, without another charge.
    food_result = sql(f"select use_care('food','{B}','{wk}','{rid(10)}')", A)
    assert count() == 32
    sql(f"select use_sign('{town}','HELLO','{rid(11)}')", A)
    assert count() == 31
    sql(f"select throw_tomato('{A}','{rid(12)}')", A)
    assert count() == 30
    assert balance() == before[1]
    assert sql(f"select use_care('food','{B}','{wk}','{rid(10)}')", A) == food_result
    assert count() == 30
    # Legacy direct message purchases consume no slot and remain available at 30.
    sql(f"select write_billboard('{town}','LEGACY','{rid(13)}')", A)
    assert count() == 30
    # Reset stock with fixture privileges, retaining all successful care/sign receipts.
    def seed_stock(n):
        sql(f"delete from tomato_receipts where actor_id='{A}'; update care_inventory set quantity=case when item='food' then {n} else 0 end where user_id='{A}'; update sign_inventory set quantity=0 where user_id='{A}'")
    for i, kind in enumerate(['food','soap','tomato','marker']):
        seed_stock(29)
        b = balance(); r = receipts()
        result = buy(kind, 100+i)
        assert count() == 30 and balance() == b - {'food':1,'soap':1,'tomato':2,'marker':3}[kind]
        assert buy(kind,100+i) == result and count() == 30
        b, r, s = balance(), receipts(), stock()
        for j, another in enumerate(['food','soap','tomato','marker']): buy(another,200+i*10+j,FULL)
        assert (balance(), receipts(), stock()) == (b,r,s)
    # A capacity rejection leaves its ID unused, so retry after freeing room succeeds.
    seed_stock(29); buy('soap',300); buy('food',301,FULL)
    sql(f"update care_inventory set quantity=quantity-1 where user_id='{A}' and item='food'")
    buy('food',301); assert count() == 30
    # Three different purchase paths contend for one slot. Exactly one succeeds.
    seed_stock(29); b, r = balance(), int(receipts())
    def race(pair):
        kind, n = pair
        try: buy(kind,n); return kind
        except AssertionError as e:
            assert FULL in str(e); return 'full'
    with ThreadPoolExecutor(3) as pool:
        results=list(pool.map(race,[('food',400),('tomato',401),('marker',402)]))
    winners=[kind for kind in results if kind!='full']
    assert len(winners)==1 and count()==30 and int(receipts())==r+1
    assert balance()==b-{'food':1,'tomato':2,'marker':3}[winners[0]]
    # Concurrent replay also consumes only one slot.
    seed_stock(29); b=balance()
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(lambda _:buy('soap',500),range(2)))
    assert results[0]==results[1] and count()==30 and balance()==b-1
    sql(f"set role authenticated; select pn_require_sack_space('{A}')",fails='permission denied')
    sql(f"set role authenticated; select pn_sack_count('{A}')",fails='permission denied')
    sql(f"set role anon; select buy_care('food','{rid(600)}')",fails='permission denied')
    print('PASS: mixed 30-slot cap, all four purchases/replays, no charges or receipts on rejection, retry after space, concurrent different-item buys and duplicate retries, existing overflow use, legacy direct signs unaffected, private helpers.')


if __name__ == '__main__': run_local(exercise)
