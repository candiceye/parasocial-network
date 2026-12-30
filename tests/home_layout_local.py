"""Homes can be rearranged: anything with a place can be moved and turned, and furniture you own can be
recolored for free. Everyone in the town sees it; only the owner can change it."""
import json
from local_postgres import bootstrap, migrate, run_local

USERS = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 4)]
A, B, C = USERS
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
    code = sql(f"select invite_code from groups where id='{town}'")
    sql(f"select join_group('{code}')", B)
    def start(gid, people):
        pairs = json.dumps([{'caretaker': p, 'ward': people[(i + 1) % len(people)]} for i, p in enumerate(people)])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    start(town, [A, B]); start(other, [C])
    sql(f"update town_wallets set balance=100 where group_id='{town}'")
    def homes(uid):
        return json.loads(sql("select pn_home_states()", uid))
    def place(uid, spot, i, j, turned='false', gid=town):
        return json.loads(sql(f"select place_furniture('{spot}',{i},{j},{turned},'{gid}')", uid))
    def color(uid, item, c, gid=town):
        return json.loads(sql(f"select color_furniture('{item}',{c},'{gid}')", uid))
    def bal(uid):
        return int(sql(f"select balance from town_wallets where user_id='{uid}' and group_id='{town}'"))

    # The mattress every home starts with moves as the bed, before anything is bought. Places are kept to four decimals.
    assert homes(A) == {}
    assert place(A, 'bed', 0.62, 0.06, 'true') == {'bed': {'at': [0.62, 0.06], 'turn': True}}
    assert place(A, 'bed', '0.56123456', '1.5') == {'bed': {'at': [0.5612, 1.5], 'turn': False}}
    assert homes(B) == {A: {'items': [], 'uses': {}, 'tv': 0, 'spots': {'bed': {'at': [0.5612, 1.5], 'turn': False}}}}, homes(B)

    # Anything else has to be yours first. A shared spot keeps one place for whichever thing is out.
    sql(f"select place_furniture('sofa',1,1,false,'{town}')", A, fails="do not own")
    sql(f"select place_furniture('tank',1,1,false,'{town}')", A, fails="do not own")
    sql(f"select place_furniture('cat',1,1,false,'{town}')", A, fails="do not own")
    for item in ('sofa_cord', 'sofa_low', 'tank', 'cat', 'rug_check', 'lamp_globe', 'picture'):
        sql(f"select buy_furniture('{item}','{town}')", A)
    spent = bal(A)
    assert place(A, 'sofa', 0.06, 0.92)['sofa'] == {'at': [0.06, 0.92], 'turn': False}
    assert place(A, 'tank', 2.55, 2.9, 'true')['tank'] == {'at': [2.55, 2.9], 'turn': True}
    assert place(A, 'cat', 3.2, 3.2)['cat'] == {'at': [3.2, 3.2], 'turn': False}
    assert place(A, 'rug', 0, 0)['rug'] == {'at': [0, 0], 'turn': False}          # the checkered rug is the one owned
    assert place(A, 'bedside', 3.06, 0.1, 'null')['bedside'] == {'at': [3.06, 0.1], 'turn': False}
    assert place(A, 'picture', 2.0, 0, 'true')['picture'] == {'at': [2.0, 0], 'turn': True}
    assert set(homes(B)[A]['spots']) == {'bed', 'sofa', 'tank', 'cat', 'rug', 'bedside', 'picture'}
    # Swapping sofas keeps the one place.
    sql(f"select use_furniture('sofa','sofa_low','{town}')", A)
    assert homes(A)[A]['uses']['sofa'] == 'sofa_low' and homes(A)[A]['spots']['sofa'] == {'at': [0.06, 0.92], 'turn': False}

    # Only real places, inside the room.
    for bad in ('sofa_cord', 'rug_check', 'lamp_globe', 'wall_sky', 'floor_tile', 'wall', 'floor', 'roof', 'tomato', ''):
        sql(f"select place_furniture('{bad}',1,1,false,'{town}')", A, fails="cannot be moved")
    sql(f"select place_furniture(null,1,1,false,'{town}')", A, fails="cannot be moved")
    for i, j in (('-0.01', '1'), ('1', '3.51'), ('null', '1'), ('1', 'null'), ("'NaN'", '1'), ('99', '99')):
        sql(f"select place_furniture('tank',{i},{j},false,'{town}')", A, fails="outside the room")
    assert place(A, 'tank', 0, 3.5)['tank'] == {'at': [0, 3.5], 'turn': False}

    # Colors: free, for furniture you own. Null goes back to the color it came in.
    assert color(A, 'sofa_cord', "'#ec8b3f'") == {'sofa_cord': '#ec8b3f'}
    assert color(A, 'tank', "'#44608a'") == {'sofa_cord': '#ec8b3f', 'tank': '#44608a'}
    assert color(A, 'sofa_cord', "'#3b7359'")['sofa_cord'] == '#3b7359'
    assert homes(B)[A]['colors'] == {'sofa_cord': '#3b7359', 'tank': '#44608a'}
    assert color(A, 'tank', 'null') == {'sofa_cord': '#3b7359'}
    assert bal(A) == spent
    for bad in ("'red'", "'#fff'", "'#EC8B3F'", "'#ec8b3g'", "'ec8b3f'", "'#ec8b3f '", "''"):
        sql(f"select color_furniture('sofa_cord',{bad},'{town}')", A, fails="not a color")
    for item in ('cat', 'cat_black', 'dog_wiener', 'wall_sky', 'floor_tile', 'sofa', 'tomato'):
        sql(f"select color_furniture('{item}','#ec8b3f','{town}')", A, fails="cannot change color")
    sql(f"select color_furniture(null,'#ec8b3f','{town}')", A, fails="cannot change color")
    sql(f"select color_furniture('bed','#ec8b3f','{town}')", A, fails="do not own")
    sql(f"select color_furniture('tv','#ec8b3f','{town}')", A, fails="do not own")
    sql(f"select color_furniture('tv',null,'{town}')", A, fails="do not own")
    # B never bought or moved anything, and cannot touch A's home.
    sql(f"select place_furniture('sofa',1,1,false,'{town}')", B, fails="do not own")
    sql(f"select color_furniture('sofa_cord','#ec8b3f','{town}')", B, fails="do not own")
    assert B not in homes(A)
    assert place(B, 'bed', 1, 1) == {'bed': {'at': [1, 1], 'turn': False}}
    assert homes(A)[A]['spots']['bed'] == {'at': [0.5612, 1.5], 'turn': False} and homes(A)[B]['spots'] == {'bed': {'at': [1, 1], 'turn': False}}
    # A home with nothing moved or recolored reads as it always did.
    sql(f"update home_styles set spots='{{}}', colors='{{}}' where user_id='{B}'")
    assert homes(A)[B] == {'items': [], 'uses': {}, 'tv': 0}

    # Wrong town, signed out, and no reaching past the functions.
    sql(f"select place_furniture('bed',1,1,false,'{other}')", A, fails="Refresh your current town")
    sql(f"select color_furniture('sofa_cord','#ec8b3f','{other}')", A, fails="Refresh your current town")
    for call in (f"place_furniture('bed',1,1,false,'{town}')", f"color_furniture('sofa_cord','#ec8b3f','{town}')"):
        sql(f"select {call}", fails="Not signed in")
    sql("select pn_furniture_spot('bed')", A, fails="permission denied")
    sql("select spots from home_styles", A, fails="permission denied")
    # Homes are per town: C's town has its own.
    assert place(C, 'bed', 2, 2, gid=other) == {'bed': {'at': [2, 2], 'turn': False}}
    assert set(homes(C)) == {C} and homes(C)[C]['spots'] == {'bed': {'at': [2, 2], 'turn': False}}
    # Every place name the app uses is one the database knows, and nothing else is.
    names = ['rug', 'bedside', 'sofa', 'plant', 'picture', 'shelf', 'bed', 'lamp_donut', 'tank', 'lamp_floor', 'tv', 'luigi', 'cat', 'cat_black', 'cat_grey',
             'cat_siamese', 'cat_tabby', 'dog_golden', 'dog_shepherd', 'dog_brown', 'dog_wiener', 'dog_maltipoo']
    known = sql("select string_agg(x, ',' order by x) from unnest(array['" + "','".join(names + ['rug_check', 'lamp', 'lamp_globe', 'sofa_curvy', 'sofa_low', 'sofa_cord', 'wall_cream', 'floor_dark']) + "']) x where pn_furniture_spot(x)")
    assert known.split(',') == sorted(names), known


run_local(exercise)
print("home layout: ok")
