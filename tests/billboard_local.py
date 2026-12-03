"""Atomic billing, durable retries, concurrency and access tests. No remote writes."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

A, B, C, G, H = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 6)]
def rid(i): return f'10000000-0000-4000-8000-{i:012}'

def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"""
      insert into auth.users(id,email) values ('{A}','a'),('{B}','b'),('{C}','c');
      insert into groups(id,name,creator_id) values ('{G}','Town','{A}'),('{H}','Other','{C}');
      update profiles set group_id='{G}' where id in ('{A}','{B}');
      update profiles set group_id='{H}' where id='{C}';
      insert into bux_ledger(user_id,delta,reason) values ('{A}',12,'undo'),('{B}',3,'undo');
    """)
    # Billing/retry cases need an expanded town. Keep B in slot 4 so the later
    # purchase race remains eligible after A selects a different town.
    sql(f"update town_memberships set slot=4 where user_id='{B}' and group_id='{G}'")
    sql(f"update profiles set slot=4,look='{{}}' where id='{B}'")
    sql(f"insert into habits(user_id,name,starts_on,position) values('{B}','Walk',pn_today(),0)")
    def buy(actor, request, body='HELLO', group=G):
        return json.loads(sql(f"select write_billboard('{group}','{body}','{rid(request)}')", actor))
    first = buy(A, 1)
    assert first['dollars'] == 9
    buy(B, 1, 'NEWER')
    assert buy(A, 1) == first
    assert sql(f"select message from town_billboards where group_id='{G}'") == 'NEWER'
    assert sql(f"select pn_total_dollars('{A}')") == '9'
    buy(A, 2, 'OWN EDIT'); buy(A, 3, 'OWN EDIT')
    assert sql(f"select pn_total_dollars('{A}')") == '3'
    # Same request concurrent: one charge, identical original results.
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: buy(A, 4, 'CONCURRENT'), range(2)))
    assert results[0] == results[1]
    assert sql(f"select pn_total_dollars('{A}')") == '0'
    sql(f"select write_billboard('{G}','NO MONEY','{rid(5)}')", A, 'need 3 BUX')
    sql(f"select write_billboard('{G}','DIFFERENT','{rid(4)}')", A, 'already used')
    sql(f"select write_billboard('{G}','STRANGER','{rid(5)}')", C, 'current town')
    for body in ('', '   ', 'x'*61):
        sql(f"select write_billboard('{G}','{body}','{rid(5)}')", A, '1 to 60')
    sql(f"select write_billboard('{G}',null,'{rid(5)}')", A, '1 to 60')
    sql(f"select write_billboard('{G}','VALID',null)", A, 'request ID')
    for role in ('anon', 'authenticated'):
        for table in ('town_billboards', 'billboard_receipts', 'bux_ledger'):
            sql(f'set role {role}; select * from {table}', fails='permission denied')
    sql(f"set role anon; select write_billboard('{G}','HI','{rid(5)}')", fails='permission denied')
    sql(f"set role authenticated; select write_billboard('{G}','HI','{rid(5)}')", fails='Not signed in')
    town=json.loads(sql('select pn_town()', A))
    assert town['group']['billboard']=='CONCURRENT'
    assert next(m for m in town['members'] if m['id']==B)['dollars'] is None
    assert json.loads(sql('select pn_town()', C))['group']['billboard'] is None
    # A stale retry after leaving still only returns its receipt, never touches either town.
    sql(f"update profiles set group_id='{H}',slot=null where id='{A}'")
    assert buy(A, 1)==first
    sql(f"select write_billboard('{G}','LEFT','{rid(5)}')", A, 'current town')
    # Different requests race for the same remaining balance, including the tomato shop.
    sql(f"insert into bux_ledger(user_id,delta,reason) values ('{B}',3,'undo')")
    def race(kind):
        try:
            if kind=='board': return buy(B, 9, 'RACE')
            sql(f"select buy_tomato('race')", B); return 'tomato'
        except AssertionError as e:
            assert 'need' in str(e); return 'rejected'
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(race, ['board','tomato']))
    assert results.count('rejected')==1
    assert int(sql(f"select pn_total_dollars('{B}')")) in (0,1)
    print('PASS: billboard atomic charges, own edits, concurrent retries and competing purchases, stale retries, validation, privacy and permissions')

if __name__=='__main__': run_local(exercise)
