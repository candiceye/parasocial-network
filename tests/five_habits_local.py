"""Habit count boundaries for onboarding and next week's plan."""
import json
from local_postgres import bootstrap, migrate, run_local

ACTOR = '00000000-0000-4000-8000-000000000001'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"insert into auth.users(id,email) values ('{ACTOR}','habits@example.invalid')")
    sql("select set_initial_habits(array[]::text[])", ACTOR, fails='Pick 2 to 5 habits.')
    sql("select set_initial_habits(array['Walk'])", ACTOR, fails='Pick 2 to 5 habits.')
    sql("select set_initial_habits(array['Walk','Read'])", ACTOR)
    assert sql("select count(*) from habits", ACTOR) == '2'
    sql("select set_initial_habits(array['Walk','Read','Stretch','Journal','Water'])", ACTOR)
    assert sql("select count(*) from habits", ACTOR) == '5'
    sql("select set_initial_habits(array['A','B','C','D','E','F'])", ACTOR, fails='Pick 2 to 5 habits.')
    assert sql("select count(*) from habits", ACTOR) == '5'
    ids = json.loads(sql("select json_agg(id order by position) from habits", ACTOR))
    def review(items, fails=None):
        return sql("select submit_review('" + json.dumps(items) + "'::jsonb)", ACTOR, fails=fails)
    keep = [{'id': hid, 'action': 'keep'} for hid in ids]
    review(keep)
    review(keep + [{'action': 'add', 'name': 'Sixth'}], fails='Keep 2 to 5 habits')
    assert sql("select count(*) from habits", ACTOR) == '5'
    review([{'id': hid, 'action': 'drop'} for hid in ids], fails='Keep 2 to 5 habits')
    review([keep[0]] + [{'id': hid, 'action': 'drop'} for hid in ids[1:]], fails='Keep 2 to 5 habits')
    review(keep[:2] + [{'id': hid, 'action': 'drop'} for hid in ids[2:]])
    active_next = "select count(*) from habits where starts_on <= pn_week_start(pn_today()) + 7 and (ends_on is null or ends_on > pn_week_start(pn_today()) + 7)"
    assert sql(active_next, ACTOR) == '2'
    review([keep[0]] + [{'id': hid, 'action': 'drop'} for hid in ids[1:]] + [{'action': 'add', 'name': name} for name in ['One','Two','Three','Four']])
    assert sql(active_next, ACTOR) == '5'
    print('PASS: onboarding and weekly review accept 2 and 5, reject 0, 1 and 6, preserve data on rejection, and replace a saved plan.')


if __name__ == '__main__':
    run_local(exercise)
