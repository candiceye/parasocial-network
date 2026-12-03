"""Additive sign inventory migration, retries, privacy and concurrency. Local only."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local
A,B,C,G,H=[f'00000000-0000-4000-8000-{i:012}' for i in range(1,6)]
def rid(i): return f'20000000-0000-4000-8000-{i:012}'
def exercise(env):
    sql=bootstrap(env); migrate(sql,upto='07_billboard.sql')
    sql(f"""insert into auth.users(id,email) values ('{A}','a'),('{B}','b'),('{C}','c');
    insert into groups(id,name,creator_id) values ('{G}','Town','{A}'),('{H}','Other','{C}');
    update profiles set group_id='{G}' where id in ('{A}','{B}');
    update profiles set group_id='{H}' where id='{C}';
    insert into bux_ledger(user_id,delta,reason) values ('{A}',30,'undo'),('{B}',3,'undo');""")
    old=json.loads(sql(f"select write_billboard('{G}','PAID BEFORE','{rid(90)}')",A))
    migrate(sql,after='07_billboard.sql')
    # Successful purchase cases run in expanded towns; a ready resident in slot 4
    # exercises the same map-size predicate without changing balances or receipts.
    sql(f"update town_memberships set slot=4 where user_id in ('{A}','{C}')")
    sql(f"update profiles set slot=4,look='{{}}' where id in ('{A}','{C}')")
    sql(f"insert into habits(user_id,name,starts_on,position) select id,'Walk',pn_today(),0 from profiles where id in ('{A}','{C}')")
    def town(actor=A): return json.loads(sql('select pn_town()',actor))
    def buy(actor,i): return json.loads(sql(f"select buy_sign('{rid(i)}')",actor))
    def use(actor,i,body='HELLO',group=G): return json.loads(sql(f"select use_sign('{group}','{body}','{rid(i)}')",actor))
    assert town()['group']['billboard']=='PAID BEFORE'
    assert town()['me']['signs']==0
    assert sql(f"select pn_total_dollars('{A}')")=='27'
    assert json.loads(sql(f"select write_billboard('{G}','PAID BEFORE','{rid(90)}')",A))==old
    first=buy(A,1); assert first=={'signs':1,'dollars':24}
    assert buy(A,1)==first
    assert town()['group']['billboard']=='PAID BEFORE' # purchase alone never replaces message
    assert town()['me']['signs']==1 # fresh server read survives reload
    used=use(A,2); assert used['signs']==0
    buy(B,1); use(B,2,'NEWER')
    assert use(A,2)==used
    assert town()['group']['billboard']=='NEWER'
    assert sql(f"select pn_total_dollars('{A}')")=='24' # use has no debit
    sql(f"select use_sign('{G}','EMPTY','{rid(3)}')",A,'no signs')
    sql(f"select use_sign('{G}','CHANGED','{rid(2)}')",A,'already used')
    sql(f"select buy_sign('{rid(2)}')",A,'already used')
    sql(f"select use_sign('{G}','HELLO','{rid(1)}')",A,'already used')
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(lambda _:buy(A,3),range(2)))
    assert results[0]==results[1] and town()['me']['signs']==1
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(lambda _:use(A,4),range(2)))
    assert results[0]==results[1] and town()['me']['signs']==0
    buy(A,5)
    def competing_use(i):
        try: return use(A,i,'RACE')
        except AssertionError as e:
            assert 'no signs' in str(e); return 'rejected'
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(competing_use,[6,7]))
    assert results.count('rejected')==1 and town()['me']['signs']==0
    for body in ('','   ','x'*61): sql(f"select use_sign('{G}','{body}','{rid(8)}')",A,'1 to 60')
    sql(f"select use_sign('{G}',null,'{rid(8)}')",A,'1 to 60')
    sql('select buy_sign(null)',A,'request ID')
    sql(f"select use_sign('{G}','HELLO',null)",A,'request ID')
    sql(f"select use_sign('{G}','HELLO','{rid(9)}')",C,'current town')
    sql(f"select buy_sign('{rid(9)}')",C,'need 3 BUX')
    assert town(C)['group']['billboard'] is None
    assert all('signs' not in m for m in town()['members'])
    for role in ('anon','authenticated'):
        for table in ('sign_inventory','sign_receipts'):
            for statement in (f'select * from {table}',f'delete from {table}',f'update {table} set user_id=user_id'):
                sql(f'set role {role}; {statement}',fails='permission denied')
    sql(f"set role anon; select buy_sign('{rid(9)}')",fails='permission denied')
    sql(f"set role authenticated; select buy_sign('{rid(9)}')",fails='Not signed in')
    # Competing purchases share the same account lock, including the legacy client.
    sql(f"insert into bux_ledger(user_id,delta,reason) values ('{B}',3,'undo')")
    def race(kind):
        try:
            if kind=='sign': return buy(B,10)
            return sql(f"select write_billboard('{G}','LEGACY','{rid(10)}')",B)
        except AssertionError as e:
            assert 'need 3 BUX' in str(e); return 'rejected'
    with ThreadPoolExecutor(2) as pool: results=list(pool.map(race,['sign','legacy']))
    assert results.count('rejected')==1 and sql(f"select pn_total_dollars('{B}')")=='0'
    # A receipt can be retried after leaving without changing either town or inventory.
    sql(f"delete from town_memberships where user_id='{A}' and group_id='{G}'"); sql(f"update profiles set group_id='{H}', slot=null where id='{A}'")
    assert use(A,2)==used and buy(A,1)==first
    sql(f"select use_sign('{G}','LEFT','{rid(99)}')",A,'current town')
    print('PASS: additive upgrade, private persistent inventory, no use fee, legacy paid compatibility, concurrent purchase/use, stale retries, validation and access')
if __name__=='__main__': run_local(exercise)
