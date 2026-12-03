"""Host-only rename history, town isolation and retries in disposable PostgreSQL."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

HOST, MEMBER, OTHER = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 4)]


def exercise(env):
    env['PGOPTIONS'] = '-c statement_timeout=8000 -c deadlock_timeout=200ms'
    sql = bootstrap(env)
    migrate(sql)
    for uid, name in [(HOST, 'Candi'), (MEMBER, 'Mira'), (OTHER, 'Jules')]:
        meta = json.dumps({'display_name': name})
        sql(f"insert into auth.users(id,email,raw_user_meta_data) values('{uid}','{name}@example.invalid','{meta}'::jsonb)")
        sql(f"update profiles set look='{{}}' where id='{uid}'")
    town = sql("select create_group('Original')", HOST)
    code = sql(f"select invite_code from groups where id='{town}'")
    sql(f"select join_group('{code}')", MEMBER)
    other = sql("select create_group('Other')", OTHER)
    events = lambda actor: json.loads(sql('select pn_history()', actor))['events']
    for actor in (MEMBER, OTHER):
        sql(f"select rename_town('{town}','Nope')", actor, fails='Only the current town creator')
    sql(f"select rename_town('{town}','Nope')", fails='Not signed in')
    sql(f"set role anon; select rename_town('{town}','Nope')", fails='permission denied')
    assert events(HOST) == []
    assert sql(f"select name from groups where id='{town}'") == 'Original'

    sql(f"select rename_town('{town}',E'  Frog Pod\\t ')", HOST)
    assert sql(f"select name from groups where id='{town}'") == 'Frog Pod'
    recorded = events(HOST)
    assert len(recorded) == 1
    event = recorded[0]
    assert event['kind'] == 'rename' and event['actor_id'] == HOST
    assert event['actor_name'] == 'Candi' and event['target_name'] == 'Frog Pod'
    assert events(MEMBER) == recorded and events(OTHER) == []

    # Retried and simultaneous identical renames create only one event.
    sql(f"select rename_town('{town}',' Frog Pod ')", HOST)
    assert events(HOST) == recorded
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda _: sql(f"select rename_town('{town}','Green Pond')", HOST), range(2)))
    assert len(events(HOST)) == 2
    assert sum(e['target_name'] == 'Green Pond' for e in events(HOST)) == 1

    # A transaction failure rolls back the name and its history together.
    sql(f"begin; select rename_town('{town}','Rollback'); select 1/0; commit", HOST, fails='division by zero')
    assert sql(f"select name from groups where id='{town}'") == 'Green Pond'
    assert len(events(HOST)) == 2

    # Changing back is a real new event. Later profile edits preserve recorded actor name.
    sql(f"select rename_town('{town}','Frog Pod')", HOST)
    sql(f"update profiles set display_name='New name' where id='{HOST}'")
    assert len(events(MEMBER)) == 3
    assert all(e['actor_name'] == 'Candi' for e in events(MEMBER))

    # A host cannot rename an unselected town, and history follows the selected town.
    other_code = sql(f"select invite_code from groups where id='{other}'")
    sql(f"select join_group('{other_code}')", HOST)
    assert events(HOST) == []
    sql(f"select rename_town('{town}','Wrong town')", HOST, fails='Choose your current town')
    sql(f"select pn_switch_town('{town}')", HOST)
    assert len(events(HOST)) == 3
    print('PASS: only host can rename; atomic history; no-op and concurrent retry deduplication; member visibility and current-town isolation; stable actor snapshot.')


if __name__ == '__main__':
    run_local(exercise)
