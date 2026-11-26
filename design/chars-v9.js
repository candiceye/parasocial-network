/* ===== Characters: trainer-style sprites, 20 x 28 cells =====
   Built as a MATERIAL map (18 x 26), then auto-shaded (light top-left,
   shadow bottom-right, cool-tinted shadows) and auto-outlined. Every
   cell still ends up one solid color. */
const INK = "#2b2540", OUT = "#2a1f2e";
const g6 = (a, b, c) => a + b + c;
const BODY = [
  g6("......","......","......"), g6("......","......","......"),
  g6("......","ssssss","......"), g6("....ss","ssssss","ss...."), g6("...sss","ssssss","sss..."),
  g6("..ssss","ssssss","ssss.."), g6("..ssss","ssssss","ssss.."), g6("..ssss","ssssss","ssss.."), g6("..ssss","ssssss","ssss.."),
  g6("..ssse","ssssss","esss.."), g6("..ssse","ssssss","esss.."),
  g6("..sscs","ssmmss","scss.."), g6("...sss","ssssss","sss..."), g6(".....s","ssssss","s....."),
  g6("......",".ssss.","......"),
  g6("....tt","tttttt","tt...."),
  g6("..aakt","tttttt","tkaa.."), g6("..aakt","tttttt","tkaa.."), g6("..aakt","tttttt","tkaa.."),
  g6("..AAkt","tttttt","tkAA.."), g6("..AAkt","tttttt","tkAA.."),
  g6(".....p","pppppp","p....."), g6(".....p","ppkkpp","p....."),
  g6(".....l","llkkll","l....."), g6(".....l","llkkll","l....."),
  g6("....ff","ff..ff","ff...."),
];
const ROWS = 26;
BODY.forEach((r, i) => { if (r.length !== 18) throw new Error(`body row ${i} is ${r.length}`); });
if (BODY.length !== ROWS) throw new Error(`body has ${BODY.length} rows`);
const HAIR = {
  Spiky: [g6("....h.","..h...","h....."), g6("...hhh",".hhh..","hhh..."), g6("..hhhh","hhhhhh","hhhh.."),
          g6(".hhhhh","hhhhhh","hhhhh."), g6("hhhhhh","hhhhhh","hhhhhh"), g6("hhhhhh","hhhhhh","hhhhhh"),
          g6("hhhh.h","hhh.hh","h.hhhh"), g6("hh...h","..h...","h...hh"), g6("h.....","......",".....h")],
  Short: [g6(".....h","hhhhhh","h....."), g6("...hhh","hhhhhh","hhh..."), g6("..hhhh","hhhhhh","hhhh.."),
          g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhhhh","hhhh..","..hhh."),
          g6(".hhhh.","......","...hh."), g6(".hh...","......","....h."), g6(".h....","......","....h.")],
  Long:  [g6(".....h","hhhhhh","h....."), g6("...hhh","hhhhhh","hhh..."), g6("..hhhh","hhhhhh","hhhh.."),
          g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhhhh","hh..hh","hhhhh."),
          g6(".hhh..","......","..hhh."), ...Array(12).fill(g6(".hh...","......","...hh.")), g6(".h....","......","....h.")],
  Bun:   [g6("......",".gggg.","......"), g6("...hhh","gggggg","hhh..."), g6("..hhhh","hhhhhh","hhhh.."),
          g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhhhh","hhhhhh","hhhhh."), g6(".hhh..","......","..hhh."),
          g6(".hh...","......","...hh."), g6(".h....","......","....h.")],
  Curly: [g6("....hh","hhhhhh","hh...."), g6("..hhhh","hhhhhh","hhhh.."), g6(".hhhhh","hhhhhh","hhhhh."),
          g6("hhhhhh","hhhhhh","hhhhhh"), g6("hhhhhh","hhhhhh","hhhhhh"), g6("hhhhhh","hhhhhh","hhhhhh"),
          g6("hhhh..","......","..hhhh"), g6("hhh...","......","...hhh"), g6("hh....","......","....hh"),
          g6("hh....","......","....hh"), g6(".h....","......","....h.")],
};
const HATS = {
  None: [],
  Cap:    [g6(".....q","qqqqqq","q....."), g6("...qqq","qqqqqq","qqq..."), g6("..qqqq","qqqqqq","qqqq.."),
           g6(".qqqqq","qqqqqq","qqqqq."), g6(".qqqqq","qqqqqq","qqqqq."), g6("rrrrrr","rrrrrr","rrrrrr")],
  Beanie: [g6("......","qqqqqq","......"), g6("...qqq","qqqqqq","qqq..."), g6("..qqqq","qqqqqq","qqqq.."),
           g6(".qqqqq","qqqqqq","qqqqq."), g6(".qqqqq","qqqqqq","qqqqq."), g6(".rrrrr","rrrrrr","rrrrr."), g6(".rrrrr","rrrrrr","rrrrr.")],
};
for (const set of [HAIR, HATS]) for (const [k, rows] of Object.entries(set)) rows.forEach((r, i) => { if (r.length !== 18) throw new Error(`${k} row ${i} is ${r.length}`); });

const SKINS  = ["#f8dcc2","#f2c29c","#e0a77e","#c68a62","#9a6444","#6e4630"];
const HAIRS  = ["#2b2034","#5a3a28","#a0643a","#e0a24a","#efd27a","#c05a4a","#e89ab8"];
const SHIRTS = ["#ef7a6b","#f6c25b","#7fae6e","#6f9fd8","#b59ae6","#f3efe6","#3a3550","#e89ab8"];
const OUTFITS = {
  "Jacket": { pants:"#4f6a9a", shoes:"#3a3550" },
  "Tee":    { pants:"#5a5e72", shoes:"#ef7a6b" },
  "Hoodie": { pants:"#3a3550", shoes:"#f3efe6" },
  "Tank":   { pants:"#c9a77e", shoes:"#f3efe6", shorts:true },
  "Dress":  { pants:"#c05a4a", shoes:"#c05a4a", dress:true },
};
const MUD = "#7a5a3a", MUD2 = "#5e4430";
const lightOf = c => mix(c, "#fffbe8", .3);
const shadowOf = c => mix(mul(c, .76), "#4a2a7a", .12);
const skinShadow = c => mix(mul(c, .88), "#a0506a", .1);

function character(look, moods = [], frame = 0, blink = false) {
  const M = BODY.map(r => [...r]);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < 18 && y < ROWS) M[y][x] = v; };
  const of = look.outfit;
  if (of === "Jacket") { for (let y = 15; y <= 20; y++) for (let x = 7; x <= 10; x++) set(x, y, "i"); set(6, 15, "i"); set(11, 15, "i"); }
  if (of === "Tee")    { for (const x of [2,3,14,15]) set(x, 18, "A"); }
  if (of === "Tank" || of === "Dress") { for (let y = 16; y <= 18; y++) for (const x of [2,3,14,15]) set(x, y, "A"); }
  if (of === "Hoodie") { for (const x of [5,6,11,12]) set(x, 14, "t"); for (const y of [16,17]) { set(7, y, "i"); set(10, y, "i"); } }
  if (OUTFITS[of].shorts) for (const y of [23,24]) for (let x = 0; x < 18; x++) if (M[y][x] === "l") set(x, y, "L");
  if (OUTFITS[of].dress) {
    for (const y of [21,22]) for (let x = 4; x <= 13; x++) set(x, y, "d");
    for (const y of [23,24]) for (let x = 0; x < 18; x++) if (M[y][x] === "l") set(x, y, "L");
  }
  if (look.bag) { for (let y = 15; y <= 18; y++) { set(6, y, "b"); set(11, y, "b"); } for (const [x, y] of [[3,14],[4,14],[13,14],[14,14],[3,15],[14,15]]) set(x, y, "B"); }
  const hairRows = HAIR[look.hair], hatRows = HATS[look.hat || "None"];
  hairRows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") set(x, y, ch); }));
  if (hatRows.length) {
    for (let y = 0; y < hatRows.length; y++) for (let x = 0; x < 18; x++) if (M[y][x] === "h" || M[y][x] === "g") set(x, y, ".");
    hatRows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") set(x, y, ch); }));
  }
  const has = m => moods.includes(m);
  if (has("happy"))  { set(7, 10, "m"); set(10, 10, "m"); }
  if (has("hungry")) { set(5, 9, "s"); set(12, 9, "s"); set(8, 12, "m"); set(9, 12, "m"); }
  if (has("mad")) {
    for (const [x, y] of [[4,7],[5,8],[13,7],[12,8]]) set(x, y, "k");
    set(7, 12, "m"); set(10, 12, "m");
  } else if (blink) { set(5, 9, "s"); set(12, 9, "s"); }
  if (has("fists") && frame % 2 === 0) {
    for (let y = 16; y <= 20; y++) for (const x of [0,1,2,3,14,15,16,17]) set(x, y, ".");
    for (const [x, y] of [[3,15],[2,14],[14,15],[15,14]]) set(x, y, "a");
    for (const [x, y] of [[1,12],[2,12],[1,13],[2,13],[15,12],[16,12],[15,13],[16,13]]) set(x, y, "A");
  }
  const skin = look.skin, top = look.shirt, hat = look.hatColor || look.shirt;
  const base = { s:skin, A:skin, L:skin, e:OUT, c:mix(skin, "#e0455f", has("mad") ? .5 : .28), m:"#7a2e3a", k:OUT,
    t:top, a:top, d:top, i:"#f3efe6", b:"#6a4a3a", B:"#c9784a", p:OUTFITS[of].pants, l:OUTFITS[of].pants, f:OUTFITS[of].shoes,
    h:look.hairColor, g:look.hairColor, q:hat, r:shadowOf(hat) };
  const group = ch => (ch === "e" || ch === "c" || ch === "m") ? "s" : ch;
  const shadeable = new Set([..."sALtadibBplfhgqr"]), lightable = new Set([..."hgtadqrfBi"]);
  const G = (x, y) => (x < 0 || y < 0 || x >= 18 || y >= ROWS || M[y][x] === ".") ? null : group(M[y][x]);
  const inner = Array.from({length:ROWS}, () => Array(18).fill(null));
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < 18; x++) {
    const ch = M[y][x]; if (ch === ".") continue;
    let c = base[ch]; const gr = group(ch);
    if (ch === gr && shadeable.has(ch)) {
      const isSkin = ch === "s" || ch === "A" || ch === "L";
      if (G(x+1, y) !== gr || G(x, y+1) !== gr) c = isSkin ? skinShadow(c) : shadowOf(c);
      else if (lightable.has(ch) && (G(x-1, y) !== gr || G(x, y-1) !== gr)) c = lightOf(c);
      else if (look.hair === "Curly" && ch === "h" && (x * 3 + y * 5) % 7 === 0) c = shadowOf(c);
      else if ((ch === "h" || ch === "q") && ((y === 2 && x >= 3 && x <= 5) || (y === 1 && x >= 4 && x <= 5))) c = lightOf(c);
    }
    inner[y][x] = c;
  }
  if (has("filthy")) for (const [x, y, c] of [[13,12,MUD],[4,12,MUD2],[6,17,MUD],[11,19,MUD2],[9,16,MUD],[5,23,MUD],[12,24,MUD2],[7,21,MUD]]) if (inner[y][x]) inner[y][x] = c;
  const g = blank(20, ROWS + 2);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < 18; x++) if (inner[y][x]) g.cells[y+1][x+1] = inner[y][x];
  for (let y = 0; y < ROWS + 2; y++) for (let x = 0; x < 20; x++) {
    if (g.cells[y][x]) continue;
    const n = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => { const X = x+dx, Y = y+dy; return X >= 0 && Y >= 0 && X < 20 && Y < ROWS + 2 && g.cells[Y][X] && g.cells[Y][X] !== OUT; });
    if (n) g.cells[y][x] = OUT;
  }
  return g;
}

const LOOKS = {
  sam: { hair:"Spiky", hairColor:"#e0a24a", skin:"#f2c29c", outfit:"Jacket", shirt:"#7fae6e", hat:"None",   bag:true },
  me:  { hair:"Long",  hairColor:"#2b2034", skin:"#f8dcc2", outfit:"Hoodie", shirt:"#ef7a6b", hat:"None",   bag:true },
  ana: { hair:"Bun",   hairColor:"#2b2034", skin:"#c68a62", outfit:"Dress",  shirt:"#6f9fd8", hat:"None",   bag:false },
  lee: { hair:"Short", hairColor:"#5a3a28", skin:"#f2c29c", outfit:"Tee",    shirt:"#f6c25b", hat:"Cap",    bag:true, hatColor:"#ef7a6b" },
  jo:  { hair:"Curly", hairColor:"#a0643a", skin:"#9a6444", outfit:"Tank",   shirt:"#b59ae6", hat:"Beanie", bag:true, hatColor:"#7fae6e" },
};
const MOODS = { sam:["mad","filthy","fists"], me:["happy"], ana:["happy"], lee:["hungry"], jo:[] };

