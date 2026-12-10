"""Town-local spending/stock, shared habit earnings, migration preservation and retry isolation."""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from local_postgres import bootstrap, migrate, run_local

USERS = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 7)]
A, B, C, D, E, F = USERS
DAY, WEEK = '2026-12-01', '2026-11-30'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto='single_care_cycle.sql')
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    for i, uid in enumerate(USERS):
        sql(f"insert into auth.users(id,email) values('{uid}','person{i}')")
        sql("select set_initial_habits(array['Walk','Read'])", uid)
        sql(f"update profiles set look='{{}}' where id='{uid}'")
    one = sql("select create_group('One')", A)
    two = sql("select create_group('Two')", B)
    def join(uid, gid):
        code = sql(f"select invite_code from groups where id='{gid}'")
        sql(f"select join_group('{code}')", uid)
    def switch(uid, gid):
        sql(f"select pn_switch_town('{gid}')", uid)
    join(A, two)
    for uid in (B,C,D,E): join(uid, one)
    switch(A, one)
    for gid, people in ((one,[A,B,C,D,E]),(two,[A,B])):
        pairs=json.dumps([{'caretaker':p,'ward':people[(i+1)%len(people)]} for i,p in enumerate(people)])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    habit1, habit2 = sql(f"select id from habits where user_id='{A}' order by position").splitlines()
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{A}',40,'practice_grant')")
    sql(f"select daily_check_in('{A}','{DAY}','00000000-0000-4000-9000-000000000001')", A)
    sql(f"select log_habit('{habit1}',null::text)", A)
    sql("select buy_care('food','00000000-0000-4000-9000-000000000002')", A)
    sql("select buy_care('soap','00000000-0000-4000-9000-000000000003')", A)
    sql("select buy_tomato('old-tomato')", A)
    sql("select buy_sign('00000000-0000-4000-9000-000000000004')", A)
    before = int(sql(f"select pn_total_dollars('{A}')"))
    assert before == 35, before
    # Membership/log/receipt state must not change as a side effect of backfill.
    old_counts = sql("select json_build_array((select count(*) from habit_logs),(select count(*) from town_history),(select count(*) from care_receipts),(select count(*) from tomato_receipts),(select count(*) from daily_check_in_receipts))")
    migrate(sql, after='single_care_cycle.sql')
    assert old_counts == sql("select json_build_array((select count(*) from habit_logs),(select count(*) from town_history),(select count(*) from care_receipts),(select count(*) from tomato_receipts),(select count(*) from daily_check_in_receipts))")
    def wallet(gid, uid=A):
        return json.loads(sql(f"select json_build_array(balance,food,soap,tomatoes,signs) from town_wallets where user_id='{uid}' and group_id='{gid}'"))
    assert wallet(one) == [35,1,1,1,1], wallet(one)
    assert wallet(two) == [0,0,0,0,0], wallet(two)
    assert sql(f"select balance from town_wallet_backfill where user_id='{A}'") == '35'
    # Shared logs appear checked in both towns. New checks earn one separately in each.
    sql(f"select log_habit('{habit2}',null::text)", A)
    assert wallet(one)[0] == 36 and wallet(two)[0] == 1
    sql(f"select log_habit('{habit2}',null::text)", A)
    assert wallet(one)[0] == 36 and wallet(two)[0] == 1
    switch(A,two)
    town = json.loads(sql('select pn_town()', A))
    assert town['economy_version'] == 2
    assert town['me']['food'] == 0 and town['me']['signs'] == 0 and town['me']['tomatoes'] == 0
    assert next(m for m in town['members'] if m['id']==A)['dollars'] == 1
    assert all(m['dollars'] is None for m in town['members'] if m['id']!=A)
    assert json.loads(sql(f"select pn_member_day('{A}','{DAY}')",A))['done']==2
    purchase='00000000-0000-4000-9000-000000000005'
    sql(f"select buy_care('food','{purchase}','{two}')",A)
    assert wallet(two)==[0,1,0,0,0] and wallet(one)==[36,1,1,1,1]
    # The same person is A's ward in both towns. Exact town binding prevents a
    # delayed first request from consuming stock after a town switch.
    sql(f"select use_care('food','{B}','{WEEK}','00000000-0000-4000-9000-000000000006','{one}')",A,fails='Refresh your current town')
    use='00000000-0000-4000-9000-000000000007'
    sql(f"select use_care('food','{B}','{WEEK}','{use}','{two}')",A)
    assert wallet(two)[1]==0 and wallet(one)[1]==1
    switch(A,one)
    sql(f"select buy_care('food','{purchase}','{two}')",A) # committed retry recovers receipt only
    sql(f"select use_care('food','{B}','{WEEK}','{use}','{two}')",A)
    assert wallet(one)==[36,1,1,1,1] and wallet(two)==[0,0,0,0,0]
    sql(f"select buy_tomato('stale-purchase','{two}')",A,fails='Refresh your current town')
    sql(f"select buy_sign('00000000-0000-4000-9000-000000000008','{two}')",A,fails='Choose your current town')
    # A new town does not retroactively receive earnings or undo debits, and
    # earns nothing while it is still a waiting room.
    third=sql("select create_group('Three')",A)
    assert wallet(third)==[0,0,0,0,0]
    undo='00000000-0000-4000-9000-000000000009'
    sql(f"select undo_habit('{habit2}','{DAY}','{undo}')",A)
    assert wallet(one)[0]==35 and wallet(two)[0]==-1 and wallet(third)[0]==0
    sql(f"select undo_habit('{habit2}','{DAY}','{undo}')",A)
    assert wallet(one)[0]==35 and wallet(two)[0]==-1
    sql(f"select log_habit('{habit2}',null::text)",A)
    assert wallet(one)[0]==36 and wallet(two)[0]==0 and wallet(third)[0]==0
    # Undo of an existing pre-migration log affects only the wallet that received
    # that legacy balance. Checking it again uses the new per-town rule.
    sql(f"select undo_habit('{habit1}','{DAY}','00000000-0000-4000-9000-000000000010')",A)
    assert wallet(one)[0]==35 and wallet(two)[0]==0 and wallet(third)[0]==0
    # Each town has independent tomatoes and markers, including old receipts.
    switch(A,two)
    sql(f"select throw_tomato('{A}','no-tomatoes','{two}')",A,fails='You need a tomato')
    sql(f"select use_sign('{two}','Hello','00000000-0000-4000-9000-000000000011')",A,fails='Your sack has no signs')
    switch(A,one)
    sql(f"select throw_tomato('{C}','one-throw','{one}')",A)
    assert wallet(one)[3]==0 and wallet(two)[3]==0
    sql(f"select use_sign('{one}','Hello','00000000-0000-4000-9000-000000000011')",A)
    assert wallet(one)[4]==0
    # Capacity is per town, not the sum of all towns.
    sql(f"update town_wallets set food=30,soap=0,tomatoes=0,signs=0 where user_id='{A}' and group_id='{one}'")
    sql(f"select buy_care('soap','00000000-0000-4000-9000-000000000012','{one}')",A,fails='Your sack is full')
    switch(A,third)
    sql(f"update town_wallets set balance=1 where user_id='{A}' and group_id='{third}'")
    sql(f"select buy_care('soap','00000000-0000-4000-9000-000000000012','{third}')",A)
    assert wallet(third)==[0,0,1,0,0]
    # Three item types contend for the last slot; one transaction may win.
    switch(A,one)
    sql(f"update town_wallets set balance=30,food=29,soap=0,tomatoes=0,signs=0 where user_id='{A}' and group_id='{one}'")
    def buy_race(kind):
        request=f'00000000-0000-4000-9000-{100+kind:012}'
        query=(f"select buy_care('food','{request}','{one}')" if kind==0 else
               f"select buy_tomato('{request}','{one}')" if kind==1 else
               f"select buy_sign('{request}','{one}')")
        try:
            sql(query,A)
            return kind
        except AssertionError as error:
            assert 'Your sack is full' in str(error),error
            return None
    with ThreadPoolExecutor(3) as pool: winners=[k for k in pool.map(buy_race,range(3)) if k is not None]
    assert len(winners)==1 and sum(wallet(one)[1:])==30
    assert wallet(one)[0]==30-[1,2,3][winners[0]]
    sql(f"update town_wallets set food=0,soap=0,tomatoes=0,signs=0 where user_id='{A}' and group_id='{one}'")
    balance=wallet(one)[0]
    query=f"select buy_care('soap','00000000-0000-4000-9000-000000000200','{one}')"
    with ThreadPoolExecutor(2) as pool: receipts=list(pool.map(lambda _:sql(query,A),range(2)))
    assert receipts[0]==receipts[1] and wallet(one)[2]==1 and wallet(one)[0]==balance-1
    # Leaving and rejoining preserves this town's wallet; it cannot mint assets.
    switch(A,third)
    join(B,third)
    retained=wallet(third)
    sql('select set_leaving(true)',A)
    assert wallet(third)==retained
    join(A,third)
    assert wallet(third)==retained
    # Legacy paid sign writing still debits only the current town, no slot use.
    switch(A,one)
    before_one=wallet(one); before_two=wallet(two)
    sql(f"select write_billboard('{one}','Legacy note','00000000-0000-4000-9000-000000000201')",A)
    assert wallet(one)[0]==before_one[0]-3 and wallet(one)[1:]==before_one[1:]
    assert wallet(two)==before_two
    # One account/day check-in independently credits every started town once (not the waiting room).
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-02'$$")
    before=[wallet(g)[0] for g in (one,two,third)]
    daily='00000000-0000-4000-9000-000000000013'
    sql(f"select daily_check_in('{A}','2026-12-02','{daily}')",A)
    assert [wallet(g)[0] for g in (one,two,third)]==[before[0]+1,before[1]+1,before[2]]
    sql(f"select daily_check_in('{A}','2026-12-02','{daily}')",A)
    sql(f"select daily_check_in('{A}','2026-12-02','00000000-0000-4000-9000-000000000014')",A)
    assert [wallet(g)[0] for g in (one,two,third)]==[before[0]+1,before[1]+1,before[2]]
    # Signup before joining has one pending balance, transferred to first town only.
    sql(f"select daily_check_in('{F}','2026-12-02','00000000-0000-4000-9000-000000000015')",F)
    assert sql(f"select pn_total_dollars('{F}')")=='1'
    join(F,two)
    join(F,third)
    assert wallet(two,F)[0]==1 and wallet(third,F)[0]==0
    # An ordinary authenticated user cannot read private wallets/events.
    sql('select * from town_wallets',A,fails='permission denied')
    sql('select * from town_wallet_events',A,fails='permission denied')
    sql(f"select pn_wallet_change('{A}','{one}',100,'cheat')",A,fails='permission denied')
    # Disband removes only that town's wallet; account deletion removes private rows.
    before_one=wallet(one); before_two=wallet(two)
    sql(f"select disband_town('{third}','Three')",B)
    assert wallet(one)==before_one and wallet(two)==before_two
    assert sql(f"select count(*) from town_wallets where group_id='{third}'")=='0'
    sql(f"delete from auth.users where id='{F}'")
    assert sql(f"select count(*) from town_wallets where user_id='{F}'")=='0'
    print('town wallets: migration, shared earnings/undo, separate spending/stock, retries, capacity, check-in and privacy passed')


run_local(exercise)
