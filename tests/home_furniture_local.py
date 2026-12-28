"""Furniture is bought with a town's BUX, kept per town, and visible to everyone who lives there."""
import json
from local_postgres import bootstrap, migrate, run_local

USERS = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 5)]
A, B, C, D = USERS
DAY, WEEK = '2026-12-10', '2026-12-07'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    for i, uid in enumerate(USERS):
        sql(f"insert into auth.users(id,email) values('{uid}','person{i}')")
        sql("select set_initial_habits(array['Walk','Read'])", uid)
        sql(f"update profiles set look='{{}}' where id='{uid}'")
    town = sql("select create_group('Town')", A)
    other = sql("select create_group('Other')", C)
    def join(uid, gid):
        code = sql(f"select invite_code from groups where id='{gid}'")
        sql(f"select join_group('{code}')", uid)
    def start(gid, people):
        pairs = json.dumps([{'caretaker': p, 'ward': people[(i + 1) % len(people)]} for i, p in enumerate(people)])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    def bal(gid, uid):
        return int(sql(f"select balance from town_wallets where user_id='{uid}' and group_id='{gid}'"))
    def buy(uid, item, gid):
        return json.loads(sql(f"select buy_furniture('{item}','{gid}')", uid))
    def homes(uid):
        return json.loads(sql("select pn_homes()", uid))
    join(B, town)
    # A town that has not started sells nothing.
    sql(f"update town_wallets set balance=9 where group_id='{town}'")
    sql(f"select buy_furniture('rug','{town}')", A, fails="has not started")
    start(town, [A, B]); start(other, [C])
    sql(f"update town_wallets set balance=9 where group_id='{town}' and user_id='{A}'")
    sql(f"update town_wallets set balance=2 where group_id='{town}' and user_id='{B}'")
    assert homes(A) == {}

    # A buys a rug (3) and a cat (8 is too much after that).
    r = buy(A, 'rug', town)
    assert r == {'bought': True, 'dollars': 6} and bal(town, A) == 6, r
    sql(f"select buy_furniture('cat','{town}')", A, fails="You need 8 BUX")
    assert bal(town, A) == 6
    # Asking again for the rug (a retry) charges nothing.
    assert buy(A, 'rug', town) == {'bought': False, 'dollars': 6} and bal(town, A) == 6
    assert buy(A, 'plant', town)['dollars'] == 4
    # Everyone in the town sees it, oldest purchase first. B can afford only the 2 BUX pieces.
    assert homes(B) == {A: ['rug', 'plant']}, homes(B)
    sql(f"select buy_furniture('lamp','{town}')", B, fails="You need 3 BUX")
    assert buy(B, 'picture', town) == {'bought': True, 'dollars': 0}
    assert homes(A) == {A: ['rug', 'plant'], B: ['picture']}
    # The spend is on the wallet's record.
    assert sql(f"select count(*), sum(delta) from town_wallet_events where user_id='{A}' and reason='buy_furniture'") == '2|-5'

    # Not furniture, wrong town, signed out.
    sql(f"select buy_furniture('tomato','{town}')", A, fails="not for sale")
    sql(f"select buy_furniture('rug','{other}')", A, fails="Refresh your current town")
    sql(f"select buy_furniture('rug','{town}')", fails="Not signed in")
    sql("select pn_homes()", fails="Not signed in")
    sql(f"select * from home_furniture", A, fails="permission denied")
    sql("select pn_furniture_price('rug')", A, fails="permission denied")

    # Homes are per town: C's town is separate, and someone with no town sees nothing.
    sql(f"update town_wallets set balance=9 where group_id='{other}' and user_id='{C}'")
    assert buy(C, 'tank', other) == {'bought': True, 'dollars': 3}
    assert homes(C) == {C: ['tank']} and homes(D) == {}
    # A joins the second town too: an empty home there, and its own wallet.
    join(A, other)
    assert homes(A) == {C: ['tank']}
    sql(f"select buy_furniture('plant','{other}')", A, fails="You need 2 BUX")
    sql(f"select pn_switch_town('{town}')", A)
    assert homes(A) == {A: ['rug', 'plant'], B: ['picture']} and bal(town, A) == 4


run_local(exercise)
print("home furniture: ok")
