
/* ======================================================================
   PIXEL RULE: every piece of art is a grid of cells; each cell is one
   solid palette color or empty. Polygons are rasterized by each cell's
   center, so no cell is ever split. Canvases are 1 cell = 1 canvas pixel,
   upscaled by a whole number. Motion happens in whole cells. Time-of-day
   tinting recolors whole cells, never blends inside one.
   ====================================================================== */
const SCALE = 3, TS = 2;   // TS: town scale
const R = (...a) => { let s = ""; for (let k = 0; k < a.length; k += 2) s += a[k].repeat(a[k+1]); return s; };
function blank(w, h, c = null) { const mk = v => Array.from({length:h}, () => Array(w).fill(v)); return { w, h, cells: mk(c), own: mk(null), lay: mk(null) }; }
function grid(rows, pal) {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`row ${i} is ${r.length} wide, expected ${w}: "${r}"`);
    for (const ch of r) if (ch !== "." && !(ch in pal)) throw new Error(`unknown color key "${ch}"`);
  });
  return { w, h: rows.length, cells: rows.map(r => [...r].map(ch => ch === "." ? null : pal[ch])) };
}
function stamp(dst, src, x0, y0, owner, layer) {
  src.cells.forEach((row, y) => row.forEach((c, x) => {
    const X = x0+x, Y = y0+y;
    if (c && X >= 0 && Y >= 0 && X < dst.w && Y < dst.h) { dst.cells[Y][X] = c; if (dst.own && owner !== undefined) dst.own[Y][X] = owner; if (dst.lay) dst.lay[Y][X] = layer || null; }
  }));
}
function put(g, x, y, c) { if (x>=0&&y>=0&&x<g.w&&y<g.h) g.cells[y][x] = c; }
function fillPoly(g, pts, c, owner) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(g.w-1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(g.h-1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + .5, py = y + .5; let pos = false, neg = false;
    for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k+1) % pts.length];
      const cr = (bx-ax)*(py-ay) - (by-ay)*(px-ax);
      if (cr > 0) pos = true; else if (cr < 0) neg = true;
    }
    if (!(pos && neg)) { g.cells[y][x] = c; if (g.own && owner !== undefined) g.own[y][x] = owner; if (g.lay) g.lay[y][x] = null; }
  }
}
const ALL = [];
const hexRGB = h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
const toHex = ([r,g,b]) => "#" + [r,g,b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2,"0")).join("");
const mix = (a, b, t) => { const A = hexRGB(a), B = hexRGB(b); return toHex(A.map((v,i) => v + (B[i]-v)*t)); };
const mul = (a, k) => toHex(hexRGB(a).map(v => v*k));
const shade = (a, k = .78) => mul(a, k);
function paint(cv, g) {
  const ctx = cv.getContext("2d"), img = ctx.createImageData(g.w, g.h), d = img.data;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.cells[y][x]; if (!c) continue;
    const [r, gg, b] = hexRGB(c), i = (y*g.w + x)*4; d[i]=r; d[i+1]=gg; d[i+2]=b; d[i+3]=255;
  }
  ctx.putImageData(img, 0, 0);
}
function canvasFor(g, scale) {
  if (!Number.isInteger(scale) || scale < 1) throw new Error(`scale must be a whole number, got ${scale}`);
  const cv = document.createElement("canvas");
  cv.className = "px"; cv.width = g.w; cv.height = g.h;
  cv.style.width = g.w*scale+"px"; cv.style.height = g.h*scale+"px";
  ALL.push({ cv, g, scale }); paint(cv, g); return cv;
}
function repaint(cv, g) { const rec = ALL.find(a => a.cv === cv); rec.g = g; paint(cv, g); }

/* ===== Pixel font (subset) ===== */
const GLYPHS = {
  A:[".###.","#...#","#...#","#####","#...#","#...#","#...#"], C:[".###.","#...#","#....","#....","#....","#...#",".###."],
  E:["#####","#....","#....","####.","#....","#....","#####"], I:["###",".#.",".#.",".#.",".#.",".#.","###"],
  K:["#...#","#..#.","#.#..","##...","#.#..","#..#.","#...#"], L:["#....","#....","#....","#....","#....","#....","#####"],
  N:["#...#","##..#","#.#.#","#..##","#...#","#...#","#...#"], O:[".###.","#...#","#...#","#...#","#...#","#...#",".###."],
  P:["####.","#...#","#...#","####.","#....","#....","#...."], R:["####.","#...#","#...#","####.","#.#..","#..#.","#...#"],
  S:[".####","#....","#....",".###.","....#","....#","####."], T:["#####","..#..","..#..","..#..","..#..","..#..","..#.."],
  U:["#...#","#...#","#...#","#...#","#...#","#...#",".###."], W:["#...#","#...#","#...#","#.#.#","#.#.#","#.#.#",".#.#."],
  Y:["#...#","#...#",".#.#.","..#..","..#..","..#..","..#.."], " ":["..","..","..","..","..","..",".."],
};
function textGrid(str, color, shadow) {
  const chars = [...str.toUpperCase()].map(ch => GLYPHS[ch]);
  const w = chars.reduce((s, g) => s + g[0].length + 1, 0) - 1 + (shadow ? 1 : 0);
  const out = blank(w, 8);
  const pass = (c, dx, dy) => { let x = 0; chars.forEach(g => { g.forEach((r, y) => [...r].forEach((ch, i) => { if (ch === "#") out.cells[y+dy][x+i+dx] = c; })); x += g[0].length + 1; }); };
  if (shadow) pass(shadow, 1, 1); pass(color, 0, 0); return out;
}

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

/* ===== Props ===== */
const FLY_A = grid(["w.w", ".o."], { o:INK, w:"#e4eef4" });
const FLY_B = grid(["...", "wow"], { o:INK, w:"#e4eef4" });
const STINK = [grid([".g", "g.", ".g", "g.", ".g"], { g:"#9db35a" }), grid(["g.", ".g", "g.", ".g", "g."], { g:"#9db35a" })];
const POOP = grid(["...d...", "..dbd..", ".dbhbd.", "dbbbbbd", ".ddddd."], { d:"#5a3a1e", b:"#7a4a22", h:"#9a6334" });
const ANGER = grid(["rr.rr", "r...r", ".....", "r...r", "rr.rr"], { r:"#e0455f" });
const TREE = grid([
  ".....gggg.....","...gggggggg...","..gggGgggggg..",".ggggggGggggg.","ggGggggggggGgg","gggggGgggggggg",
  "ggggggggGggggg",".ggggggggggg..","..gdggggdgg...","...ddddddd....","......tt......","......tt......","......tt......",
].map(r => r.padEnd(14, ".")), { g:"#7fae6e", G:"#a2cb8f", d:"#5f8f55", t:"#8a6a4c" });
const CONE = grid([".o.", ".w.", "ooo"], { o:"#ef8a4a", w:"#ffffff" });
const LAMP = grid(["lll", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", "ppp"], { l:"#fff3c4", p:"#4a4466" });
const SHELTER = grid([
  R("r",20), R("r",20), R(".",1,"p",1,".",16,"p",1,".",1),
  ...Array(7).fill(R(".",1,"p",1,"g",16,"p",1,".",1)),
  R(".",1,"p",1,".",16,"p",1,".",1), R(".",1,"p",1,".",1,"b",14,".",1,"p",1,".",1), R(".",1,"p",1,".",1,"k",1,".",12,"k",1,".",1,"p",1,".",1),
  R(".",1,"p",1,".",16,"p",1,".",1),
], { r:"#ef7a6b", p:INK, g:"#d6ebf5", b:"#8a6a4c", k:INK });

/* ===== Time of day ===== */
const PHASES = {
  sunrise:   { label:"Sunrise",   sky:"#f3b3bd", world: c => mix(c, "#ff8fa8", .2),                       chars: c => mix(c, "#ff8fa8", .1),  lit:.25, statusfg:INK },
  day:       { label:"Day",       sky:"#cfe6f2", world: c => c,                                          chars: c => c,                       lit:0,   statusfg:INK },
  afternoon: { label:"Afternoon", sky:"#f3d39a", world: c => mix(c, "#ffad42", .18),                     chars: c => mix(c, "#ffad42", .08), lit:.1,  statusfg:INK },
  night:     { label:"Night",     sky:"#1f2447", world: c => mix(mul(c, .42), "#25306a", .32),          chars: c => mix(mul(c, .72), "#3a4280", .15), lit:.6, statusfg:"#e8e6f5" },
};
const EMISSIVE = new Set(["#ffe9a3", "#fff3c4", "#fffbe6", "#ffd98a"]);
function phaseNow() { const h = new Date().getHours(); return h >= 5 && h < 8 ? "sunrise" : h >= 8 && h < 15 ? "day" : h >= 15 && h < 19 ? "afternoon" : "night"; }
const tintCache = {};
function applyPhase(g, phase) {
  const P = PHASES[phase], cache = tintCache[phase] || (tintCache[phase] = { w:{}, c:{} });
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.cells[y][x]; if (!c || EMISSIVE.has(c)) continue;
    const isChar = g.lay[y][x] === "c", m = isChar ? cache.c : cache.w;
    g.cells[y][x] = m[c] || (m[c] = (isChar ? P.chars : P.world)(c));
  }
  return g;
}

/* ===== Isometric town (tile = 48 x 24 cells) ===== */
const N = 7, HW = 24, HH = 12;
const W = 352, H = 268, OX = 176, OY = 78;
const P = (i, j) => [OX + (i - j) * HW, OY + (i + j) * HH];
const up = (p, h) => [p[0], p[1] - h];
const add = (p, dx, dy) => [p[0] + dx, p[1] + dy];
const center = (i, j) => P(i + .5, j + .5);
const GROUND = { g:["#a9cf92","#a2c98a"], s:["#ece3d2","#e4dac7"], r:["#8e8ba0","#8e8ba0"], d:["#c9a77e","#c3a077"] };
const MAP = ["ggggggg", "gssssss", "gsrrrrr", "gsrgggg", "gsrgggg", "dsrgggg", "gsrgggg"];
const HOMES = [
  { who:"sam", i:2, j:0, face:"j", walls:["#f0b49c","#d9957e","#c27c68"], h:40, name:"Sam",     st:["bad","Stinky"], you:true, stand:[2,1] },
  { who:"me",  i:4, j:0, face:"j", walls:["#f5d58f","#e2bb6c","#c9a052"], h:52, name:"Candice", st:["ok","Fresh"],  stand:[4,1] },
  { who:"ana", i:6, j:0, face:"j", walls:["#a9d4c0","#8cbca6","#71a38c"], h:40, name:"Ana",     st:["ok","Fresh"],  stand:[6,1] },
  { who:"lee", i:0, j:3, face:"i", walls:["#c8b8e8","#ae9cd6","#9583bf"], h:46, name:"Lee",     st:["meh","Hungry"], stand:[1,3] },
];
const TREES = [[0,0],[1,0],[3,0],[5,0],[0,1],[0,2],[0,4],[0,6],[4,4],[6,3],[3,5],[6,6]];
const LAMPS = [[3,1],[5,1],[1,4]];

function box(g, i0, j0, i1, j1, h, [cl, cr, ct], owner) {
  const T = P(i0, j0), Rr = P(i1, j0), B = P(i1, j1), L = P(i0, j1);
  fillPoly(g, [L, B, up(B,h), up(L,h)], cl, owner);
  fillPoly(g, [B, Rr, up(Rr,h), up(B,h)], cr, owner);
  fillPoly(g, [up(T,h), up(Rr,h), up(B,h), up(L,h)], ct, owner);
  return { T, R: Rr, B, L };
}
// a parallelogram on a building face: "j" face runs (2,1) per step, "i" face runs (2,-1)
function facePoly(origin, dir, s, z, w, hgt) {
  const sy = dir === "j" ? 1 : -1, p = add(origin, s, sy * s / 2 - z);
  return [p, add(p, w, sy * w / 2), add(p, w, sy * w / 2 - hgt), add(p, 0, -hgt)];
}
function building(g, home, litChance, seed) {
  const a = 1/12, h = home.h, who = home.who;
  const { L, B } = box(g, home.i + a, home.j + a, home.i + 1 - a, home.j + 1 - a, h, home.walls, who);
  // roof parapet + rooftop box
  const T2 = up(P(home.i+a, home.j+a), h), R2 = up(P(home.i+1-a, home.j+a), h), B2 = up(P(home.i+1-a, home.j+1-a), h), L2 = up(P(home.i+a, home.j+1-a), h);
  fillPoly(g, [add(T2,0,2), add(R2,-4,0), add(B2,0,-2), add(L2,4,0)], shade(home.walls[2], .9), who);
  const rb = { i: home.i + .375, j: home.j + .375 };
  const rbT = up(P(rb.i, rb.j), h + 0), rbR = up(P(rb.i + .25, rb.j), h), rbB = up(P(rb.i + .25, rb.j + .25), h), rbL = up(P(rb.i, rb.j + .25), h);
  fillPoly(g, [rbL, rbB, up(rbB, 5), up(rbL, 5)], "#d9d2c4", who);
  fillPoly(g, [rbB, rbR, up(rbR, 5), up(rbB, 5)], "#bfb7a8", who);
  fillPoly(g, [up(rbT,5), up(rbR,5), up(rbB,5), up(rbL,5)], "#ece6da", who);
  // windows: one per floor on each visible face (each face is 20 cells wide in x)
  let n = 0;
  for (const [origin, dir] of [[L, "j"], [B, "i"]]) {
    for (let z = 5; z + 12 < h; z += 14) for (const s of [4]) {
      n++;
      if (dir === home.face && z < 14) continue;          // ground floor of the front face has the door
      const lit = ((seed * 31 + n * 17) % 100) / 100 < litChance;
      fillPoly(g, facePoly(origin, dir, s, z, 12, 10), "#5a5470", who);
      fillPoly(g, facePoly(origin, dir, s + 2, z + 2, 8, 6), lit ? "#ffe9a3" : "#bfe0ef", who);
      fillPoly(g, facePoly(origin, dir, s + 6, z + 2, 0.01, 6), "#5a5470", who);
    }
  }
  const origin = home.face === "j" ? L : B;
  fillPoly(g, facePoly(origin, home.face, 6, 0, 8, 14), "#5a5470", who);
  fillPoly(g, facePoly(origin, home.face, 8, 0, 4, 12), "#7a5a44", who);
  fillPoly(g, facePoly(origin, home.face, 2, 15, 16, 3), "#ef7a6b", who);
}

function sky(g, phase, frame) {
  if (phase === "night") {
    for (let k = 0; k < 70; k++) { const x = (k * 97) % W, y = (k * 53) % 70; if ((k + Math.floor(frame / 6)) % 13 !== 0) put(g, x, y, "#fffbe6"); }
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const dx = x - 4, dy = y - 4; if (dx*dx + dy*dy <= 16 && !((x-6)*(x-6) + (y-3)*(y-3) <= 10)) put(g, W - 40 + x, 14 + y, "#fffbe6"); }
  } else {
    const sun = phase === "sunrise" ? [36, 52, "#ffd98a"] : phase === "afternoon" ? [W - 44, 34, "#ffd98a"] : [W - 60, 14, "#fff3c4"];
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const dx = x - 5, dy = y - 5; if (dx*dx + dy*dy <= 25) put(g, sun[0] + x, sun[1] + y, sun[2]); }
    const drift = Math.floor(frame / 10) % W;
    for (const [cx, cy, w] of [[40, 22, 22], [210, 12, 28], [300, 48, 16]]) {
      const x = (cx + drift) % (W + 30) - 30;
      for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < w; xx++) put(g, x + xx, cy + yy, "#ffffff");
      for (let xx = 4; xx < w - 5; xx++) { put(g, x + xx, cy - 1, "#ffffff"); put(g, x + xx, cy - 2, "#ffffff"); }
    }
  }
}

function drawTown(frame, phase) {
  const g = blank(W, H), night = phase === "night";
  sky(g, phase, frame);
  for (let i = 0; i < N; i++) fillPoly(g, [P(i, N), P(i+1, N), add(P(i+1, N), 0, 12), add(P(i, N), 0, 12)], "#b38c66");
  for (let j = 0; j < N; j++) fillPoly(g, [P(N, j), P(N, j+1), add(P(N, j+1), 0, 12), add(P(N, j), 0, 12)], "#937052");
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = MAP[j][i]; fillPoly(g, [P(i,j), P(i+1,j), P(i+1,j+1), P(i,j+1)], GROUND[k][(i + j) % 2]);
  }
  for (let i = 3; i < N; i++) { const c = center(i, 2); fillPoly(g, [add(c,-6,-3), add(c,-2,-3), add(c,6,1), add(c,2,1)], "#f1ead8"); }
  for (let j = 3; j < N; j++) { const c = center(2, j); fillPoly(g, [add(c,-6,1), add(c,2,-3), add(c,6,-3), add(c,-2,1)], "#f1ead8"); }
  if (night) for (const [i, j] of LAMPS) { const c = center(i, j); fillPoly(g, [add(c,10,-4), add(c,22,2), add(c,10,8), add(c,-2,2)], "#ffd98a"); }
  // poop by Sam
  const sc = center(2, 1);
  for (const [dx, dy] of [[-20, 4], [14, 7], [-6, 10]]) stamp(g, POOP, sc[0] + dx, sc[1] + dy - 4, "sam");
  const lot = center(0, 5);
  for (const [dx, dy] of [[-10,-4],[8,-2],[-2,4]]) stamp(g, CONE, lot[0] + dx, lot[1] + dy, "jo");

  const things = [];
  const litChance = PHASES[phase].lit;
  HOMES.forEach((h, n) => things.push({ d: h.i + h.j, k: 0, draw: () => building(g, h, litChance, n + 3) }));
  for (const [i, j] of TREES) things.push({ d: i + j, k: 1, draw: () => { const c = center(i, j); stamp(g, TREE, c[0] - 7, c[1] - 11); } });
  for (const [i, j] of LAMPS) things.push({ d: i + j + .3, k: 1, draw: () => { const c = center(i, j); stamp(g, LAMP, c[0] + 9, c[1] - 14); } });
  things.push({ d: 10, k: 1, draw: () => {
    const c = center(5, 5);
    fillPoly(g, [add(c,0,-8), add(c,16,0), add(c,0,8), add(c,-16,0)], "#d9d2c4");
    fillPoly(g, [add(c,0,-5), add(c,10,0), add(c,0,5), add(c,-10,0)], "#8ec7e0");
    const jet = frame % 2 ? [[0,-2],[0,-3],[0,-4],[0,-5],[-1,-6],[1,-6],[-2,-4],[2,-4]] : [[0,-2],[0,-3],[0,-4],[0,-5],[0,-6],[-1,-7],[1,-7],[-2,-5],[2,-5]];
    jet.forEach(([dx,dy]) => put(g, c[0]+dx, c[1]+dy, "#e4f3fa"));
  }});
  things.push({ d: 7, k: 1, draw: () => { const c = center(1, 6); stamp(g, SHELTER, c[0] - 10, c[1] - 14, "jo"); } });
  const t = frame % 54, ci = 6.6 - t / 12;
  things.push({ d: ci + 2.5, k: 2, draw: () => {
    box(g, ci - .3, 2.3, ci + .3, 2.7, 6, ["#6f9fd8", "#5a86bd", "#8ab6ea"]);
    const c = P(ci, 2.5); fillPoly(g, [add(c,-8,-10), add(c,0,-14), add(c,8,-10), add(c,0,-6)], night ? "#ffe9a3" : "#cfe6f5");
  }});
  for (const h of HOMES) {
    const [i, j] = h.stand, c = center(i, j), mad = h.who === "sam";
    let dx = 0, dy = 0;
    if (mad) { dx = [0, 1, 0, -1][frame % 4]; dy = frame % 2 ? -1 : 0; }
    else if ((frame + h.i * 5) % 14 < 2) dy = -1;
    const blink = (frame + h.i * 7) % 19 === 0;
    things.push({ d: i + j + .1, k: 3, draw: () => {
      stamp(g, character(LOOKS[h.who], MOODS[h.who], frame, blink), c[0] - 10 + dx, c[1] - 26 + dy, h.who, "c");
      if (mad) {
        if (frame % 4 < 2) stamp(g, ANGER, c[0] + 9 + dx, c[1] - 32 + dy, "sam", "c");
        const orbit = [[13,0],[9,-6],[0,-8],[-9,-6],[-13,0],[-9,5],[0,6],[9,5]];
        [0, 3, 5].forEach((off, n) => { const [ox, oy] = orbit[(frame + off) % 8]; stamp(g, (frame + n) % 2 ? FLY_A : FLY_B, c[0] - 1 + ox, c[1] - 21 + oy, "sam", "c"); });
        stamp(g, frame % 2 ? FLY_A : FLY_B, c[0] - 18 + (frame % 4 < 2 ? 0 : 1), c[1] - 2, "sam", "c");
        [[-16, 0], [14, 3], [-3, 5]].forEach(([sx2, ph]) => { const rise = (frame + ph) % 7; stamp(g, STINK[(frame + ph) % 2], c[0] + sx2, c[1] - 14 - rise, "sam", "c"); });
      }
    }});
  }
  const jc = center(1, 6);
  things.push({ d: 7.2, k: 3, draw: () => stamp(g, character(LOOKS.jo, [], frame, frame % 23 === 0), jc[0] - 10, jc[1] - 25 + ((frame % 16) < 2 ? -1 : 0), "jo", "c") });
  things.sort((a, b) => a.d - b.d || a.k - b.k).forEach(t => t.draw());
  return applyPhase(g, phase);
}

