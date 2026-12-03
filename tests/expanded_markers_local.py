"""Marker purchase unlock follows visible map expansion; retries and old inventory remain safe."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

U = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 7)]
def rid(i): return f'20000000-0000-4000-8000-{i:012}'

def exercise(env):
    env['PGOPTIONS'] = '-c statement_timeout=8000 -c deadlock_timeout=200ms'
    sql = bootstrap(env); migrate(sql)
    for i, uid in enumerate(U):
        sql(f"insert into auth.users(id,email) values('{uid}','p{i}@example.invalid')")
        sql(f"update profiles set look='{{}}' where id='{uid}'")
        sql("select set_initial_habits(array['Walk'])",uid)
    town = sql("select create_group('Small')",U[0])
    code = sql(f"select invite_code from groups where id='{town}'")
    for uid in U[1:4]: sql(f"select join_group('{code}')",uid)
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{U[0]}',30,'undo')")
    def buy(i): return json.loads(sql(f"select buy_sign('{rid(i)}')",U[0]))
    def legacy(i, text='HELLO'): return json.loads(sql(f"select write_billboard('{town}','{text}','{rid(i)}')",U[0]))
    def quantity(): return sql(f"select coalesce((select quantity from sign_inventory where user_id='{U[0]}'),0)")
    def expanded(): return sql(f"select pn_town_expanded('{town}')") == 't'
    assert not expanded()
    sql(f"select buy_sign('{rid(1)}')",U[0],fails='Markers unlock')
    sql(f"select write_billboard('{town}','HELLO','{rid(2)}')",U[0],fails='Markers unlock')
    assert quantity() == '0' and sql(f"select pn_total_dollars('{U[0]}')") == '30'
    assert sql('select count(*) from sign_receipts') == '0'
    assert sql('select count(*) from billboard_receipts') == '0'
    sql(f"select join_group('{code}')",U[4])
    assert expanded()
    first=buy(1); old=legacy(2)
    assert first == {'signs':1,'dollars':27} and old['dollars']==24
    # A high slot alone does not expand the rendered map until onboarding is ready.
    sql(f"update profiles set look=null where id='{U[4]}'")
    assert not expanded()
    assert buy(1)==first and legacy(2)==old
    sql(f"select buy_sign('{rid(3)}')",U[0],fails='Markers unlock')
    sql(f"update profiles set look='{{}}' where id='{U[4]}'")
    sql(f"delete from habits where user_id='{U[4]}'")
    assert not expanded()
    # An in-ring visible resident still expands the map even without active habits.
    sql(f"insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values('{town}',pn_week_start(pn_today()),pn_today(),'{U[4]}','{U[4]}')")
    assert expanded(); buy(3)
    sql(f"delete from assignments where group_id='{town}'")
    assert not expanded()
    # Already-owned markers remain usable in a small town, without a second fee.
    used=json.loads(sql(f"select use_sign('{town}','SMALL SIGN','{rid(4)}')",U[0]))
    assert used['signs']==1 and used['message']=='SMALL SIGN'
    assert sql(f"select pn_total_dollars('{U[0]}')")=='21'
    # Selected-town scope: expansion of an unselected town does not unlock a tiny one.
    sql("select set_initial_habits(array['Walk'])",U[4])
    assert expanded()
    other=sql("select create_group('Other')",U[5])
    other_code=sql(f"select invite_code from groups where id='{other}'")
    sql(f"select join_group('{other_code}')",U[0])
    sql(f"select buy_sign('{rid(5)}')",U[0],fails='Markers unlock')
    assert buy(1)==first and legacy(2)==old
    sql(f"select pn_switch_town('{town}')",U[0])
    # Slots can have holes: match the rendered size, not a raw headcount threshold.
    sql(f"delete from town_memberships where user_id='{U[1]}' and group_id='{town}'")
    assert expanded()
    with ThreadPoolExecutor(2) as pool: same=list(pool.map(lambda _:buy(6),range(2)))
    assert same[0]==same[1] and quantity()=='2'
    assert sql(f"select pn_total_dollars('{U[0]}')")=='18'
    sql(f"set role anon; select buy_sign('{rid(8)}')",fails='permission denied')
    sql(f"set role authenticated; select pn_town_expanded('{town}')",fails='permission denied')
    print('PASS: small-town and legacy purchases blocked without side effects; slot/readiness/ring expansion; current-town scoping; existing inventory use; retries after shrink/switch; concurrent purchase deduplication; private helper.')

if __name__=='__main__': run_local(exercise)
