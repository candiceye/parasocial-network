"""A full town of 12 in disposable PostgreSQL: signups racing for the last spots, a played week,
leaving, new arrivals, the Monday ring, account deletion and disbanding.

Run: LC_ALL=en_US.UTF-8 python3 tests/twelve_people_local.py
"""
import json
import random
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

U = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 21)]   # 20 possible people
CREATOR = U[0]
WEEK1, WEEK2, WEEK3 = '2026-11-30', '2026-12-07', '2026-12-14'


def ring(ids, rng):
    order = ids[:]
    rng.shuffle(order)
    return [{'caretaker': c, 'ward': order[(k + 1) % len(order)]} for k, c in enumerate(order)]


def exercise(env):
    env['PGOPTIONS'] = '-c statement_timeout=15000 -c deadlock_timeout=200ms'
    sql = bootstrap(env)
    migrate(sql)
    rng = random.Random(7)
    j = lambda q, actor=None: json.loads(sql(q, actor))
    def day(d): sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")
    def town(actor): return j("select pn_town()", actor)
    def signup(uid, invite=None, name=None):
        meta = json.dumps({'display_name': name or f'P{U.index(uid)}', **({'invite_code': invite} if invite else {})})
        sql(f"insert into auth.users(id,email,raw_user_meta_data) values ('{uid}','{uid}@x.test','{meta}'::jsonb)")
    def onboard(uid):
        sql("select set_initial_habits(array['Walk','Read','Stretch'])", uid)
        sql(f"update profiles set look='{{\"hair\":\"Short\"}}' where id='{uid}'", uid)
    def ring_members(gid, ws): return j(f"select pn_ring_input('{gid}','{ws}')")['members']
    def start(gid, ws, first):
        pairs = ring(ring_members(gid, ws), rng)
        assert sql(f"select pn_apply_week('{gid}','{ws}','{first}','{json.dumps(pairs)}')") == 't'
        return pairs

    # 1. Creator makes a town on Wednesday.
    day('2026-12-02')
    signup(CREATOR, name='Candice')
    gid = sql("select create_group('San Francisco')", CREATOR)
    invite = sql(f"select invite_code from groups where id='{gid}'")

    # 2. Fourteen friends tap the invite at the same moment; only 11 spots are left.
    def try_signup(uid):
        try: signup(uid, invite); return 'joined'
        except AssertionError as e: return 'full' if 'full (12 people)' in str(e) else str(e)
    with ThreadPoolExecutor(14) as pool:
        results = list(pool.map(try_signup, U[1:15]))
    assert results.count('joined') == 11 and results.count('full') == 3, results
    members = [r for r in sql(f"select id from profiles where group_id='{gid}' order by slot").split('\n')]
    assert len(members) == 12
    assert sql(f"select array_agg(slot order by slot) from profiles where group_id='{gid}'") == '{0,1,2,3,4,5,6,7,8,9,10,11}'
    # A rejected signup leaves no account behind (the insert rolled back).
    outsiders = [u for u in U[1:15] if u not in members]
    assert sql(f"select count(*) from auth.users where id in ({','.join(repr(u) for u in outsiders)})") == '0'
    # An existing account without a town cannot squeeze in either.
    signup(U[15])
    sql(f"select join_group('{invite}')", U[15], fails='full (12 people)')

    # 3. Everyone finishes onboarding and gets their first daily BUX.
    for uid in members:
        onboard(uid)
        assert j(f"select daily_check_in('{uid}',pn_today(),gen_random_uuid())", uid)['awarded'] is True
    assert ring_members(gid, WEEK1) == members

    # 4. The creator starts: one loop through all 12.
    pairs = start(gid, WEEK1, '2026-12-02')
    assert sql(f"select count(*) from assignments where group_id='{gid}'") == '12'
    assert sql(f"select count(*) from ward_state where group_id='{gid}'") == '12'
    ward_of = {p['caretaker']: p['ward'] for p in pairs}
    seen, cur = set(), members[0]
    while cur not in seen: seen.add(cur); cur = ward_of[cur]
    assert len(seen) == 12, 'ring is one cycle through everybody'

    # 5. Every person sees all 12 neighbours, only their own BUX, and their own ward.
    for uid in members:
        t = town(uid)
        assert len(t['members']) == 12 and all(m['in_ring'] for m in t['members'])
        mine = [m for m in t['members'] if m['id'] == uid][0]
        assert mine['dollars'] == 1 and all(m['dollars'] is None for m in t['members'] if m['id'] != uid)
        assert mine['ward_id'] == ward_of[uid]

    # 6. A busy Wednesday: everyone checks habits, buys and uses care, a few tomatoes fly, one undo.
    habits = {uid: sql(f"select array_to_json(array_agg(id order by position)) from habits where user_id='{uid}'") for uid in members}
    habits = {k: json.loads(v) for k, v in habits.items()}
    for uid in members:
        for h in habits[uid]:
            sql(f"select log_habit('{h}',null::text)", uid)
        assert town(uid)['members'][0] is not None
    for uid in members:
        mine = [m for m in town(uid)['members'] if m['id'] == uid][0]
        assert mine['dollars'] == 4, mine['dollars']          # 1 check-in + 3 habits
    for uid in members[:6]:
        sql("select buy_care('food',gen_random_uuid())", uid)
        sql(f"select use_care('food','{ward_of[uid]}','{WEEK1}',gen_random_uuid())", uid)
    for k, uid in enumerate(members[6:9]):
        sql(f"select buy_tomato('t{k}')", uid)
        target = [m for m in members if m not in (uid, ward_of[uid])][k]
        sql(f"select throw_tomato('{target}','x{k}')", uid)
    victim = members[11]
    version = sql(f"select created_at from habit_logs where habit_id='{habits[victim][0]}' and day=pn_today()")
    sql(f"select undo_habit('{habits[victim][0]}',pn_today(),gen_random_uuid(),'{version}')", victim)
    me = [m for m in town(victim)['members'] if m['id'] == victim][0]
    assert me['dollars'] == 3 and me['days'][2]['done'] == 2
    history = j("select pn_history()", members[3])
    events, cursor = history['events'], history['nextCursor']
    while cursor:
        page = j(f"select pn_history('{cursor}')", members[3])
        events += page['events']; cursor = page['nextCursor']
    kinds = [e['kind'] for e in events]
    assert kinds.count('tomato') == 3 and kinds.count('undo') == 1 and kinds.count('task') >= 12, kinds
    # Changing the sign with a marker shows up in everyone's History, once even if retried.
    sql("select buy_sign(gen_random_uuid())", members[2])
    rid = '11111111-2222-4333-8444-555555555555'
    for _ in range(2): sql(f"select use_sign('{gid}','Go team','{rid}')", members[2])
    top = j("select pn_history()", members[9])['events'][0]
    assert (top['kind'], top['target_name'], top['actor_id']) == ('sign', 'Go team', members[2]), top
    assert sql(f"select count(*) from town_history where kind='sign' and group_id='{gid}'") == '1'
    # Anyone can open any neighbour's day card.
    for uid in members:
        other = members[(members.index(uid) + 5) % 12]
        assert j(f"select pn_member_day('{other}',pn_today())", uid) is not None

    # 7. Days pass with nobody playing: meters drain, alerts are produced for all 12.
    day('2026-12-05')
    alerts = j("select coalesce(json_agg(e),'[]') from pn_meter_events(pn_today()) e")
    assert {a['ward_id'] for a in alerts} <= set(members)
    for uid in members:
        mine = [m for m in town(uid)['members'] if m['id'] == uid][0]
        assert 0 <= mine['clean'] <= 3 and 0 <= mine['fed'] <= 3

    # 8. Two people leave at the end of the week. The town is still "full" until Monday.
    leavers = members[4:6]
    for uid in leavers: sql("select set_leaving(true)", uid)
    signup(U[16]); signup(U[17])
    sql(f"select join_group('{invite}')", U[16], fails='full (12 people)')

    # 9. Monday: leavers move out, their slots free up, the ring is rebuilt for 10 people.
    day(WEEK2)
    pairs2 = start(gid, WEEK2, WEEK2)
    stay = [m for m in members if m not in leavers]
    assert sorted(p['caretaker'] for p in pairs2) == sorted(stay)
    assert sql(f"select count(*) from profiles where group_id='{gid}'") == '10'
    for uid in leavers:
        t = town(uid)
        assert t['me']['group_id'] is None and t['members'] == []
        assert j(f"select pn_total_dollars('{uid}')") is not None    # they keep their BUX
    for uid in stay:
        mine = [m for m in town(uid)['members'] if m['id'] == uid][0]
        assert (mine['clean'], mine['fed'], mine['tomatoed']) == (3, 3, False), 'Monday reset'

    # 10. Two new friends join mid-week: they get the freed slots and wait at the bus stop.
    day('2026-12-09')
    for uid in U[16:18]:
        sql(f"select join_group('{invite}')", uid)
        onboard(uid)
    slots = sql(f"select array_agg(slot order by slot) from profiles where group_id='{gid}'")
    assert slots == '{0,1,2,3,4,5,6,7,8,9,10,11}', slots
    t = town(U[16])
    newbie = [m for m in t['members'] if m['id'] == U[16]][0]
    assert len(t['members']) == 12 and newbie['in_ring'] is False and newbie['clean'] is None
    # A bus stop player can still earn BUX by checking habits.
    h16 = json.loads(sql(f"select array_to_json(array_agg(id)) from habits where user_id='{U[16]}'"))
    sql(f"select log_habit('{h16[0]}',null::text)", U[16])

    # 11. Someone's account is deleted mid-week (from the Supabase dashboard).
    gone = stay[2]
    their_caretaker = [p['caretaker'] for p in pairs2 if p['ward'] == gone][0]
    their_ward = [p['ward'] for p in pairs2 if p['caretaker'] == gone][0]
    sql(f"delete from auth.users where id='{gone}'")
    assert sql(f"select count(*) from profiles where group_id='{gid}'") == '11'
    for uid in [m for m in stay if m != gone] + U[16:18]:
        t = town(uid)
        assert len(t['members']) == 11 and all(m['id'] != gone for m in t['members'])
        j("select pn_history()", uid)
    # Their old caretaker has nobody to look after until Monday; nothing crashes.
    ct = [m for m in town(their_caretaker)['members'] if m['id'] == their_caretaker][0]
    assert ct['ward_id'] is None
    hc = json.loads(sql(f"select array_to_json(array_agg(id)) from habits where user_id='{their_caretaker}'"))
    sql(f"select log_habit('{hc[1]}',null::text)", their_caretaker)
    assert [m for m in town(their_ward)['members'] if m['id'] == their_ward][0]['caretaker_id'] is None

    # 12. Next Monday everyone (including the two new arrivals) is in one ring of 11.
    day(WEEK3)
    pairs3 = start(gid, WEEK3, WEEK3)
    assert len(pairs3) == 11 and {p['caretaker'] for p in pairs3} == {p['ward'] for p in pairs3}
    assert U[16] in {p['caretaker'] for p in pairs3}
    for uid in U[16:18]:
        assert [m for m in town(uid)['members'] if m['id'] == uid][0]['in_ring'] is True

    # 13. Deleting the creator's account must not wipe out the town for everyone else.
    others = [m for m in stay if m not in (gone, CREATOR)] + U[16:18]
    sql(f"delete from auth.users where id='{CREATOR}'")
    assert sql(f"select count(*) from groups where id='{gid}'") == '1', 'town survives its creator'
    new_creator = sql(f"select creator_id from groups where id='{gid}'")
    assert new_creator in others
    assert sql(f"select count(*) from profiles where group_id='{gid}'") == '10'
    assert len(town(others[0])['members']) == 10

    # 14. The new owner disbands the town: everyone goes back to setup, keeping their stuff.
    before = {uid: j(f"select pn_total_dollars('{uid}')") for uid in others}
    name = sql(f"select name from groups where id='{gid}'")
    sql(f"select disband_town('{gid}','{name}')", new_creator)
    for uid in others:
        t = town(uid)
        assert t['me']['group_id'] is None and t['group'] is None
        assert j(f"select pn_total_dollars('{uid}')") == before[uid]
    # They can start a fresh town together.
    g2 = sql("select create_group('Round two')", others[0])
    inv2 = sql(f"select invite_code from groups where id='{g2}'")
    for uid in others[1:]:
        sql(f"select join_group('{inv2}')", uid)
    assert sql(f"select count(*) from profiles where group_id='{g2}'") == str(len(others))
    assert sql(f"select count(*) from groups where id='{gid}'") == '0', 'disband really removes the old town'

    # 15. The new town's creator leaves before Start: the next resident can manage it.
    sql("select set_leaving(true)", others[0])
    heir = sql(f"select id from profiles where group_id='{g2}' order by slot limit 1")
    assert sql(f"select creator_id from groups where id='{g2}'") == heir
    sql(f"select rename_town('{g2}','Round three')", heir)
    # After Start, a leaving creator hands the town on at the Monday move-out.
    for uid in others[1:]: sql(f"update profiles set look='{{}}' where id='{uid}'")
    day('2026-12-16')
    start(g2, WEEK3, '2026-12-16')
    sql("select set_leaving(true)", heir)
    sql(f"select rename_town('{g2}','Still mine')", heir)          # still the owner until Monday
    day('2026-12-21')
    start(g2, '2026-12-21', '2026-12-21')
    nxt = sql(f"select creator_id from groups where id='{g2}'")
    assert nxt != heir and sql(f"select group_id from profiles where id='{nxt}'") == g2

    # 16. A creator alone in their town moves out: the empty town and its invite go away.
    signup(U[18]); signup(U[19])
    solo = sql("select create_group('Solo')", U[18])
    solo_invite = sql(f"select invite_code from groups where id='{solo}'")
    sql("select set_leaving(true)", U[18])
    assert sql(f"select count(*) from groups where id='{solo}'") == '0'
    sql(f"select join_group('{solo_invite}')", U[19], fails='not valid')
    # The delete route hands the town on first, while the creator still lives there.
    duo = sql("select create_group('Duo')", U[18])
    sql(f"select join_group('{sql(f"select invite_code from groups where id='{duo}'")}')", U[19])
    sql(f"select pn_hand_on_account('{U[18]}')")
    assert sql(f"select creator_id from groups where id='{duo}'") == U[19]
    sql(f"select pn_hand_on_account('{U[18]}')", U[18], fails='permission denied')
    sql(f"delete from auth.users where id='{U[18]}'")
    assert sql(f"select count(*) from profiles where group_id='{duo}'") == '1'
    print('twelve people: all checks passed')


if __name__ == '__main__':
    run_local(exercise)
