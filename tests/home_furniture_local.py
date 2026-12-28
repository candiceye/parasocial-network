"""Furniture, pets, walls and floors are bought with a town's BUX, kept per town, and visible to everyone who
lives there. Shared spots hold one thing at a time, and the TV has one button."""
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
    def use(uid, slot, item, gid):
        return json.loads(sql(f"select use_furniture('{slot}',{item},'{gid}')", uid))
    def homes(uid):
        return json.loads(sql("select pn_home_states()", uid))
    def old_homes(uid):
        return json.loads(sql("select pn_homes()", uid))
    join(B, town)
    # A town that has not started sells nothing.
    sql(f"update town_wallets set balance=9 where group_id='{town}'")
    sql(f"select buy_furniture('rug','{town}')", A, fails="has not started")
    start(town, [A, B]); start(other, [C])
    sql(f"update town_wallets set balance=9 where group_id='{town}' and user_id='{A}'")
    sql(f"update town_wallets set balance=2 where group_id='{town}' and user_id='{B}'")
    assert homes(A) == {} and old_homes(A) == {}

    # A buys a rug (3) and cannot yet afford a cat (8).
    r = buy(A, 'rug', town)
    assert r == {'bought': True, 'dollars': 6} and bal(town, A) == 6, r
    sql(f"select buy_furniture('cat','{town}')", A, fails="You need 8 BUX")
    assert bal(town, A) == 6
    # Asking again for the rug (a retry) charges nothing.
    assert buy(A, 'rug', town) == {'bought': False, 'dollars': 6} and bal(town, A) == 6
    assert buy(A, 'plant', town)['dollars'] == 4
    # Everyone in the town sees it, oldest purchase first. A rug has a shared spot, so it goes straight out.
    assert homes(B) == {A: {'items': ['rug', 'plant'], 'uses': {'rug': 'rug'}, 'tv': 0}}, homes(B)
    # The app that is already out still gets the simple list it expects.
    assert old_homes(B) == {A: ['rug', 'plant']}
    sql(f"select buy_furniture('lamp','{town}')", B, fails="You need 3 BUX")
    assert buy(B, 'picture', town) == {'bought': True, 'dollars': 0}
    assert homes(A)[B] == {'items': ['picture'], 'uses': {}, 'tv': 0}
    assert sql(f"select count(*), sum(delta) from town_wallet_events where user_id='{A}' and reason='buy_furniture'") == '2|-5'

    # Shared spots. A second rug takes the spot when bought; A can put the first one back, or a wall up.
    sql(f"update town_wallets set balance=40 where group_id='{town}' and user_id='{A}'")
    assert buy(A, 'rug_check', town)['bought'] is True
    assert homes(A)[A]['uses'] == {'rug': 'rug_check'}
    assert use(A, 'rug', "'rug'", town) == {'rug': 'rug'}
    buy(A, 'sofa_cord', town)
    # Walls and floors are free: nothing to buy, any of them can go up, and it costs nothing.
    before = bal(town, A)
    use(A, 'wall', "'wall_sky'", town); use(A, 'floor', "'floor_tile'", town)
    assert homes(A)[A]['uses'] == {'rug': 'rug', 'wall': 'wall_sky', 'floor': 'floor_tile', 'sofa': 'sofa_cord'}
    assert 'wall_sky' not in homes(A)[A]['items'] and bal(town, A) == before
    # Back to the house's own wall, then a different one.
    assert use(A, 'wall', 'null', town) == {'rug': 'rug', 'floor': 'floor_tile', 'sofa': 'sofa_cord'}
    assert use(A, 'wall', "'wall_dots'", town)['wall'] == 'wall_dots'
    # B owns nothing and can still paint.
    assert use(B, 'wall', "'wall_stripes'", town) == {'wall': 'wall_stripes'}
    bought = bal(town, A)
    # Not owned, wrong spot, or not a spot.
    sql(f"select use_furniture('sofa','sofa_low','{town}')", A, fails="do not own")
    sql(f"select use_furniture('floor','wall_sky','{town}')", A, fails="does not go there")
    sql(f"select use_furniture('rug','plant','{town}')", A, fails="does not go there")
    sql(f"select use_furniture('roof','rug','{town}')", A, fails="not a spot")
    sql(f"select use_furniture('rug','rug','{town}')", B, fails="do not own")
    assert bal(town, A) == bought

    # The TV: nothing to press until you own one. Then on at 1, off, on at 2, ... and round again after 5.
    sql(f"select switch_tv('{town}')", A, fails="do not have a TV")
    sql(f"update town_wallets set balance=12 where group_id='{town}' and user_id='{A}'")
    buy(A, 'tv', town)
    presses = [int(sql(f"select switch_tv('{town}')", A)) for _ in range(12)]
    assert presses == [1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 1, 0], presses
    assert int(sql(f"select switch_tv('{town}')", A)) == 2 and homes(B)[A]['tv'] == 2
    sql(f"select switch_tv('{town}')", B, fails="do not have a TV")

    # Everything in the shop can be bought, and nothing else.
    sql(f"update town_wallets set balance=500 where group_id='{town}' and user_id='{B}'")
    items = sql("select string_agg(x, ',') from unnest(array['plant','picture','rug','rug_check','lamp','lamp_globe','shelf','bed','lamp_donut','tank','lamp_floor','sofa_curvy','sofa_low','sofa_cord','tv','luigi','cat','cat_black','cat_grey','cat_siamese','cat_tabby','dog_golden','dog_shepherd','dog_brown','dog_wiener','dog_maltipoo','wall_cream','wall_sky','wall_rose','wall_stripes','wall_dots','floor_dark','floor_tile','floor_carpet']) x").split(',')
    for item in items:
        buy(B, item, town)
    assert len(homes(A)[B]['items']) == len(items) == 34
    assert bal(town, B) == 500 - int(sql("select sum(pn_furniture_price(x)) from unnest(array['" + "','".join(items) + "']) x")) + 2   # the picture was bought earlier
    assert homes(A)[B]['uses'] == {'rug': 'rug_check', 'bedside': 'lamp_globe', 'sofa': 'sofa_cord', 'wall': 'wall_dots', 'floor': 'floor_carpet'}
    sql(f"select buy_furniture('tomato','{town}')", A, fails="not for sale")
    sql(f"insert into home_furniture(user_id, group_id, item) values('{A}','{town}','tomato')", fails="home_furniture_item_check")

    # Wrong town, signed out, and no reaching past the functions.
    sql(f"select buy_furniture('rug','{other}')", A, fails="Refresh your current town")
    sql(f"select use_furniture('rug','rug','{other}')", A, fails="Refresh your current town")
    sql(f"select switch_tv('{other}')", A, fails="Refresh your current town")
    for call in (f"buy_furniture('rug','{town}')", f"use_furniture('rug','rug','{town}')", f"switch_tv('{town}')", "pn_home_states()"):
        sql(f"select {call}", fails="Not signed in")
    sql("select * from home_furniture", A, fails="permission denied")
    sql("select * from home_styles", A, fails="permission denied")
    sql("select pn_furniture_price('rug')", A, fails="permission denied")
    sql("select pn_furniture_slot('rug')", A, fails="permission denied")

    # Homes are per town: C's town is separate, and someone with no town sees nothing.
    sql(f"update town_wallets set balance=9 where group_id='{other}' and user_id='{C}'")
    assert buy(C, 'tank', other) == {'bought': True, 'dollars': 3}
    assert homes(C) == {C: {'items': ['tank'], 'uses': {}, 'tv': 0}} and homes(D) == {}
    # A joins the second town too: an empty home there, and its own wallet.
    join(A, other)
    assert homes(A) == homes(C)
    sql(f"select buy_furniture('plant','{other}')", A, fails="You need 2 BUX")
    sql(f"select pn_switch_town('{town}')", A)
    assert homes(A)[A]['tv'] == 2 and set(homes(A)) == {A, B}


run_local(exercise)
print("home furniture: ok")
