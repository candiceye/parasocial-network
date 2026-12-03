// src/pixel/grid.ts
var HEX = /^#[0-9a-f]{6}$/;
function blank(w, h, fill = null, meta = false) {
  const mk = (v) => Array.from({ length: h }, () => Array(w).fill(v));
  const g = { w, h, cells: mk(fill) };
  if (meta) {
    g.own = mk(null);
    g.lay = mk(null);
  }
  return g;
}
function fromRows(rows, pal, name = "sprite") {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name}: row ${i} is ${r.length} wide, expected ${w}: "${r}"`);
    for (const ch of r) if (ch !== "." && !(ch in pal)) throw new Error(`${name}: unknown color key "${ch}"`);
  });
  for (const [k, c] of Object.entries(pal)) if (!HEX.test(c)) throw new Error(`${name}: key ${k} has bad color ${c}`);
  return { w, h: rows.length, cells: rows.map((r) => [...r].map((ch) => ch === "." ? null : pal[ch])) };
}
function stamp(dst, src, x0, y0, owner, layer = null) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.cells[y][x];
    const X = x0 + x, Y = y0 + y;
    if (c && X >= 0 && Y >= 0 && X < dst.w && Y < dst.h) {
      dst.cells[Y][X] = c;
      if (dst.own && owner !== void 0) dst.own[Y][X] = owner;
      if (dst.lay) dst.lay[Y][X] = layer;
    }
  }
}
function put(g, x, y, c, owner, layer = null) {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && y >= 0 && x < g.w && y < g.h) {
    g.cells[y][x] = c;
    if (g.own && owner !== void 0) g.own[y][x] = owner;
    if (g.lay) g.lay[y][x] = layer;
  }
}
function fillPoly(g, pts, c, owner) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(g.w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(g.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    let pos = false, neg = false;
    for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
      const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (cr > 0) pos = true;
      else if (cr < 0) neg = true;
    }
    if (!(pos && neg)) {
      g.cells[y][x] = c;
      if (g.own && owner !== void 0) g.own[y][x] = owner;
      if (g.lay) g.lay[y][x] = null;
    }
  }
}
function rect(g, x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(g, xx, yy, c);
}

// src/pixel/font.ts
var G = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
  J: ["..###", "...#.", "...#.", "...#.", "#..#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["#...#", "#...#", "#...#", "#####", "....#", "....#", "....#"],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  ":": [".", "#", ".", ".", ".", "#", "."],
  "!": ["#", "#", "#", "#", "#", ".", "#"],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "'": ["#", "#", ".", ".", ".", ".", "."],
  ".": [".", ".", ".", ".", ".", ".", "#"],
  ",": ["..", "..", "..", "..", "..", ".#", "#."],
  "$": ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  " ": ["..", "..", "..", "..", "..", "..", ".."]
};
for (const [k, rows] of Object.entries(G)) {
  if (rows.length !== 7) throw new Error(`glyph ${k} has ${rows.length} rows`);
  rows.forEach((r, i) => {
    if (r.length !== rows[0].length) throw new Error(`glyph ${k} row ${i} width`);
  });
}
function textWidth(str) {
  const chars = [...str.toUpperCase()].map((ch) => G[ch] || G["?"]);
  return chars.reduce((s, g) => s + g[0].length + 1, 0) - 1;
}
function textGrid(str, color, shadow) {
  const chars = [...str.toUpperCase()].map((ch) => G[ch] || G["?"]);
  const w = Math.max(1, textWidth(str) + (shadow ? 1 : 0));
  const out2 = blank(w, shadow ? 8 : 7);
  const pass = (c, dx, dy) => {
    let x = 0;
    for (const g of chars) {
      g.forEach((r, y) => [...r].forEach((ch, i) => {
        if (ch === "#") out2.cells[y + dy][x + i + dx] = c;
      }));
      x += g[0].length + 1;
    }
  };
  if (shadow) pass(shadow, 1, 1);
  pass(color, 0, 0);
  return out2;
}

// src/pixel/billboard.ts
function billboardLines(message) {
  const lines = [];
  let line = "";
  for (const word of message.trim().split(/\s+/)) {
    if (line && textWidth(`${line} ${word}`) <= 96) {
      line += ` ${word}`;
      continue;
    }
    if (line) {
      lines.push(line);
      line = "";
    }
    for (const ch of word) {
      if (line && textWidth(line + ch) > 96) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["YOUR WORDS HERE"];
}
function billboardGrid(message) {
  const lines = billboardLines(message);
  const faceHeight = Math.max(36, lines.length * 9 + 12);
  const g = blank(108, faceHeight + 46);
  rect(g, 42, faceHeight, 4, 46, "#9c8bc6");
  rect(g, 62, faceHeight, 4, 46, "#9c8bc6");
  rect(g, 0, 0, 108, faceHeight, "#b5a4dc");
  rect(g, 3, 3, 102, faceHeight - 7, "#fff1b8");
  const top = Math.floor((faceHeight - lines.length * 9 + 2) / 2);
  lines.forEach((line, i) => {
    const text = textGrid(line, "#6c6690");
    stamp(g, text, Math.floor((108 - text.w) / 2), top + i * 9);
  });
  return g;
}

// src/pixel/color.ts
var hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
var toHex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
var mix = (a, b, t) => {
  const A = hexRGB(a), B = hexRGB(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};
var mul = (a, k) => toHex(hexRGB(a).map((v) => v * k));

// src/pixel/character.ts
var HAIRSTYLES = [
  "Short",
  "Bob",
  "Long",
  "Bun",
  "Curly",
  "Spiky",
  "Long side part",
  "Wolf cut",
  "Long curls",
  "Curly top",
  "Afro",
  "Locs",
  "Braids",
  "Slick",
  "Bald"
];
var SKINS = ["#fde7d6", "#f6d0b1", "#e8b48f", "#cf9670", "#a8714f", "#7a5038"];
var HAIR_COLORS = ["#4d4066", "#6b4a3a", "#a87650", "#e8bf6a", "#f4e1a1", "#e0806c", "#f2a7c3", "#9fb4e8"];
var TOP_COLORS = ["#f7a396", "#f9cf7e", "#a5d8a4", "#93c5ef", "#c5aef0", "#fbf3e6", "#7a7396", "#f5abc9"];
var DEFAULT_LOOK = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: false, facialHair: "None" };
var W = 16;
var H = 24;
function check(rows, name, keys) {
  rows.forEach((r, i) => {
    if (r.length !== W) throw new Error(`${name}: row ${i} is ${r.length} wide, expected ${W}: "${r}"`);
    for (const ch of r) if (ch !== "." && !keys.includes(ch)) throw new Error(`${name}: unknown key "${ch}"`);
  });
  return rows;
}
var BODY = check([
  "................",
  "................",
  "................",
  "....ssssssss....",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "....ssssssss....",
  "......ssss......",
  "...tttttttttt...",
  "..atttttttttta..",
  ".aa.tttttttt.aa.",
  ".aa.tttttttt.aa.",
  ".aa.tttttttt.aa.",
  ".AA.tttttttt.AA.",
  "....jjjjjjjj....",
  "....jjj..jjj....",
  "....jjj..jjj....",
  "....fff..fff....",
  "...ffff..ffff..."
], "body", "sAtajf");
if (BODY.length !== H) throw new Error(`body has ${BODY.length} rows`);
var HAIR = {
  Short: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hh........hh..",
    "..hh........hh..",
    "..h..........h.."
  ],
  Bob: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhhhhhhhhhh.",
    ".hhh........hhh.",
    ".hhh........hhh.",
    ".hh..........hh.",
    ".hh..........hh.",
    ".hhh........hhh.",
    "..hh........hh.."
  ],
  Long: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhh..hhhhhh.",
    ".hhhh......hhhh.",
    ".hhh........hhh.",
    ".hh..........hh.",
    ".hh..........hh.",
    ".hhh........hhh.",
    ".hhhh......hhhh.",
    ".hhhh......hhhh.",
    "..hh........hh..",
    "..hh........hh..",
    "..hh........hh..",
    "...h........h..."
  ],
  Bun: [
    "......hHhh......",
    "......hhhh......",
    "....hhhhhhhh....",
    "...hHHhhhhHHh...",
    "..hhhhhhhhhhhh..",
    "..hhh......hhh..",
    "..hh........hh..",
    "..h..........h.."
  ],
  Curly: [
    "....hh.hh.hh....",
    "...hhhhhhhhhh...",
    "..hhHHhkhhHHhh..",
    ".hhHHhhhhkhHHhh.",
    "hhkhhhkhhhhhkhhh",
    "hhhhkhhhhkhhhhhh",
    "hhhh........hhhh",
    ".hhh........hhh.",
    "hhk..........khh",
    ".hh..........hh.",
    "hhh..........hhh",
    ".h............h."
  ],
  Spiky: [
    "....h...h...h...",
    "...hh..hhh.hhh..",
    "..hhhHhhhHHhhh..",
    ".hhHHhhhhhhHHhh.",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hhh.h..h.hhh..",
    "..hh........hh..",
    "..h..........h.."
  ],
  // A low part over the right brow and a longer sweep over the left temple.
  "Long side part": [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhhhhhh.hhh.",
    ".hhhhhhhh...hhh.",
    ".hhhhhh.....hhh.",
    ".hhhh........hh.",
    ".hhh.........hh.",
    ".hhh........hhh.",
    ".hhhh......hhhh.",
    ".hhhh......hhhh.",
    "..hh........hh..",
    "..hh........hh..",
    "..hh........hh..",
    "...h........h..."
  ],
  "Wolf cut": [
    "................",
    "....h......h....",
    "....hHHhhHHh....",
    "..hhhhhhhhhhhh..",
    ".hhHHhhhhhhHHhh.",
    ".hhhhhhhhhhhhhh.",
    "..hhhh.hh.hhhh..",
    "..hhh......hhh..",
    ".hhh........hhh.",
    "hhhh........hhhh",
    "..hh........hh..",
    ".hhh........hhh.",
    "hhhh........hhhh",
    "..hhh......hhh..",
    "..hhh......hhh..",
    ".hhh........hhh.",
    "hhh..........hhh",
    "..hh........hh..",
    "..h..........h.."
  ],
  "Long curls": [
    "................",
    "....hh....hh....",
    "...hhhhhhhhhh...",
    "..hHHhhhhhhHHh..",
    "..hhhhhhhhhhhh..",
    ".hhhhhhhhhhhhhh.",
    "hhhhhh....hhhhhh",
    ".hhhhh....hhhhh.",
    ".hhh........hhh.",
    "hhhh........hhhh",
    ".hhhhzzzzzzhhhh.",
    "zhhhhzzzzzzhhhhz",
    "hhhhzzzzzzzzhhhh",
    "hhhhzzzzzzzzhhhh",
    "zhhhzzzzzzzzhhhz",
    "hhhhzzzzzzzzhhhh",
    "hhhhhzzzzzzhhhhh",
    ".hhh........hhh."
  ],
  "Curly top": [
    "................",
    "....hh.hh.hh....",
    "...hhhhhhhhhh...",
    "..hhwhhhhhhwhh..",
    ".hhhhwwhhhwwhhh.",
    ".hhhhhhhhhhhhhh.",
    ".hhhh.hhhh.hhhh.",
    "..hh........hh..",
    "..h..........h.."
  ],
  Afro: [
    "....hhhhhhhh....",
    "..hhhhhhhhhhhh..",
    ".hhhHHhhhhHHhhh.",
    ".hhhhhhhhhhhhhh.",
    "hhhhhhhhhhhhhhhh",
    "hhhhhh....hhhhhh",
    "hhhhh......hhhhh",
    "hhhhh......hhhhh",
    "hhhh........hhhh",
    ".hhh........hhh.",
    ".hh..........hh.",
    "..h..........h.."
  ],
  Locs: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    "hhhhhh....hhhhhh",
    "hhkhhh....hhhkhh",
    "hhkhhh....hhhkhh",
    "hhkhh......hhkhh",
    "hhkhh......hhkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkhh......hhkhh",
    "h..h........h..h",
    "...h........h..."
  ],
  Braids: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhh..hhhhhh.",
    ".hhhh......hhhh.",
    ".hhh........hhh.",
    "..hh........hh..",
    "..hw........wh..",
    ".hhh........hhh.",
    "hhw..........whh",
    ".hhh........hhh.",
    "..hwh......hwh..",
    ".hhh........hhh.",
    "hhw..........whh",
    ".hhh........hhh.",
    "..vv........vv..",
    "..hh........hh.."
  ],
  Slick: [
    "................",
    "................",
    "....hhhhhhh.....",
    "..hhHHhhhh.hhh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhh..hhh..",
    "..hhh.......hh..",
    "..hh........h..."
  ],
  Bald: [
    "................",
    "................",
    "................",
    "................",
    ".....WW.........",
    "....W..........."
  ]
};
for (const [k, rows] of Object.entries(HAIR)) check(rows, `hair ${k}`, "hHkwWzv");
var HAT_ROWS = {
  None: [],
  Cap: [
    "................",
    ".....qqqqqq.....",
    "...qqqrrqqqqq...",
    "..qqqqqqqqqqqq..",
    "..qqqqqqqqqqqq..",
    ".rrrrrrrrrrrrrr."
  ],
  Beanie: [
    ".......rr.......",
    ".....qqqqqq.....",
    "...qqqqqqqqqq...",
    "..qqqqqqqqqqqq..",
    "..qqqqqqqqqqqq..",
    "..rrrrrrrrrrrr..",
    "..rrrrrrrrrrrr.."
  ],
  Cowboy: [
    "................",
    ".....qq..qq.....",
    "....qqqqqqqq....",
    "....qqqqqqqq....",
    "q...rrrrrrrr...q",
    "qqqqqqqqqqqqqqqq"
  ],
  // The Santa cap folds to the right and ends in a white pom.
  Santa: [
    "......qqqqq.....",
    "....qqqqqqqqq...",
    "...qqqqqqqqqqq..",
    "..qqqqqqqqqqqqoo",
    "..qqqqqqqqqqqqoo",
    ".oooooooooooooo.",
    ".oooooooooooooo."
  ],
  "Football helmet": [
    "......qQQq......",
    "....qqqQQqqq....",
    "...qqqqQQqqqq...",
    "..qqqqqQQqqqqq..",
    "..qqqqqQQqqqqq..",
    "..rrrrrrrrrrrr..",
    "..qq........qq..",
    "..qq........qq..",
    "..qq........qq..",
    "..qooooooooooq.."
  ],
  "Cat ears": [
    "..q..........q..",
    "..qq........qq..",
    ".qqPq......qPqq.",
    ".qPPqq....qqPPq.",
    ".qqqqqq..qqqqqq."
  ],
  "Party hat": [
    ".......oo.......",
    ".......qq.......",
    "......qQQq......",
    ".....qqQQqq.....",
    "....rrrrrrrr...."
  ]
};
var PERCHED_HATS = ["Cat ears", "Party hat"];
var HAT_COLORS = {
  Cowboy: "#b98251",
  Santa: "#cb4855",
  "Football helmet": "#576eab",
  "Party hat": "#a572c3"
};
var FACIAL_Y = 8;
var FACIAL = {
  None: [],
  Scruff: [
    "................",
    "................",
    "...g........g...",
    "....gg....gg....",
    "......gggg......"
  ],
  Beard: [
    "...y........y...",
    "...y........y...",
    "...yy......yy...",
    "....yyy..yyy....",
    "......yyyy......"
  ],
  Mustache: [
    "................",
    "......yyyy......",
    ".....y....y....."
  ]
};
for (const [k, rows] of Object.entries(FACIAL)) check(rows, `facial hair ${k}`, "gy");
for (const [k, rows] of Object.entries(HAT_ROWS)) check(rows, `hat ${k}`, "qQrPo");
var OUTFIT_COLORS = {
  "Vertical stripe": { pants: "#7d8fb8", shoes: "#ffffff" },
  "Horizontal stripe": { pants: "#7d8fb8", shoes: "#ffffff" },
  Jacket: { pants: "#8fa3cf", shoes: "#6f6a8e" },
  Tee: { pants: "#8f89b0", shoes: "#ffffff" },
  Hoodie: { pants: "#7f7ba3", shoes: "#ffffff" },
  Tank: { pants: "#d9c7a5", shoes: "#ffffff" },
  Dress: { pants: "#8f89b0", shoes: "#7a7396" }
};
var INK = "#4d4066";
var lum = (c) => {
  const [r, g, b] = hexRGB(c);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};
var loOf = (c) => mix(mul(c, 0.88), "#7a5a9a", 0.1);
var skinLo = (c) => mix(mul(c, 0.95), "#e08a7a", 0.16);
function shade(K, ramps) {
  const empty = (x, y) => x < 0 || y < 0 || x >= W || y >= H || K[y][x] === null;
  return K.map((row, y) => row.map((k, x) => {
    if (k === null) return null;
    const r = ramps[k];
    if (r === void 0) throw new Error(`character: key "${k}" has no color`);
    if (typeof r === "string") return r;
    let lo = empty(x, y + 1);
    for (let i = 1; i <= (r.band || 1); i++) if (empty(x + i, y)) lo = true;
    if (r.under && y > 0 && K[y - 1][x] !== null && r.under.includes(K[y - 1][x])) lo = true;
    return lo && r.lo ? r.lo : r.mid;
  }));
}
var NEUTRAL = { face: "smile", muddy: false };
function materialMap(look, expr = NEUTRAL, blink = false) {
  const M = BODY.map((r) => [...r].map((ch) => ch === "." ? null : ch));
  const set = (x, y, v) => {
    if (x >= 0 && y >= 0 && x < W && y < H) M[y][x] = v;
  };
  const is = (x, y, v) => x >= 0 && y >= 0 && x < W && y < H && M[y][x] === v;
  const of = look.outfit;
  if (of === "Jacket") for (let y = 13; y <= 18; y++) {
    set(7, y, "i");
    set(8, y, "i");
  }
  const stripes = of === "Vertical stripe" || of === "Horizontal stripe";
  if (of === "Tee" || of === "Dress" || stripes) {
    for (let y = 16; y <= 18; y++) for (const x of [1, 2, 13, 14]) if (is(x, y, "a") || is(x, y, "A")) set(x, y, "A");
  }
  if (stripes) {
    for (let y = 13; y <= 18; y++) for (let x = 1; x <= 14; x++) {
      const on = of === "Vertical stripe" ? x % 2 === 0 : y === 14 || y === 17;
      if (on && (is(x, y, "t") || is(x, y, "a"))) set(x, y, "S");
    }
  }
  if (of === "Hoodie") {
    for (const x of [4, 5, 10, 11]) set(x, 12, "t");
    for (const y of [14, 15]) {
      set(6, y, "i");
      set(9, y, "i");
    }
    for (let x = 5; x <= 10; x++) set(x, 17, "a");
  }
  if (of === "Tank") {
    for (let x = 3; x <= 12; x++) set(x, 13, x === 5 || x === 10 ? "t" : x >= 6 && x <= 9 ? "A" : null);
    for (const x of [2, 13]) set(x, 14, "A");
    for (const x of [3, 12]) set(x, 14, null);
    for (let y = 15; y <= 18; y++) for (const x of [1, 2, 13, 14]) set(x, y, "A");
    for (let x = 4; x <= 11; x++) {
      if (is(x, 21, "j")) set(x, 21, "L");
    }
  }
  if (of === "Dress") {
    for (let x = 4; x <= 11; x++) set(x, 19, "d");
    for (let x = 3; x <= 12; x++) set(x, 20, "d");
    for (const x of [4, 5, 6, 9, 10, 11]) set(x, 21, "L");
  }
  HAIR[look.hair].forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === "z" ? M[y][x] === null : ch !== ".") set(x, y, ch);
  }));
  const hat = HAT_ROWS[look.hat];
  if (hat.length) {
    if (!PERCHED_HATS.includes(look.hat)) {
      for (let y = 0; y < hat.length - 1; y++) for (let x = 0; x < W; x++) if (M[y][x] && "hHkwWzv".includes(M[y][x])) set(x, y, null);
    }
    hat.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch !== ".") set(x, y, ch);
    }));
  }
  FACIAL[look.facialHair ?? "None"].forEach((r, i) => [...r].forEach((ch, x) => {
    if (ch !== "." && is(x, FACIAL_Y + i, "s")) set(x, FACIAL_Y + i, ch);
  }));
  if (!blink) {
    set(5, 8, "e");
    set(10, 8, "e");
  }
  if (expr.face === "frown") {
    set(4, 6, "e");
    set(5, 7, "e");
    set(11, 6, "e");
    set(10, 7, "e");
    set(4, 9, "x");
    set(11, 9, "x");
    set(7, 10, "e");
    set(8, 10, "e");
    set(6, 11, "e");
    set(9, 11, "e");
  } else if (expr.face === "flat") {
    set(4, 7, "e");
    set(11, 7, "e");
    set(7, 10, "m");
    set(8, 10, "m");
    set(7, 11, "m");
    set(8, 11, "m");
  } else {
    set(4, 9, "p");
    set(11, 9, "p");
    set(7, 10, "m");
    set(8, 10, "m");
  }
  if (expr.muddy) {
    for (const [x, y, k] of [[6, 15, "u"], [7, 16, "U"], [10, 17, "u"], [11, 16, "U"], [5, 20, "u"], [10, 21, "u"], [4, 23, "u"], [11, 22, "u"], [3, 9, "u"], [12, 10, "u"]]) {
      if (M[y][x] && !"eHmpx".includes(M[y][x])) set(x, y, k);
    }
  }
  return M;
}
function character(look, opts = {}) {
  const { face = "smile", muddy = false, blink = false } = opts;
  const K = materialMap(look, { face, muddy }, blink);
  const top = look.top, hair = look.hairColor, skin = look.skin;
  const oc = OUTFIT_COLORS[look.outfit];
  const sleeve = mix(top, loOf(top), 0.55);
  const hatC = look.hat === "Cat ears" ? hair : HAT_COLORS[look.hat] ?? top;
  const hatBand = look.hat === "Cap" ? loOf(loOf(top)) : look.hat === "Beanie" ? mix(top, "#ffffff", 0.45) : loOf(hatC);
  const stripeC = lum(top) > 205 ? mix(top, "#764554", 0.42) : mix(top, "#fff5e8", 0.72);
  const skinRamp = { mid: skin, lo: skinLo(skin) };
  const ramps = {
    s: { ...skinRamp, under: "hHkqrwQ" },
    A: skinRamp,
    L: skinRamp,
    e: INK,
    m: "#e07d86",
    p: mix(skin, "#f48a8a", 0.4),
    x: mix(skin, "#e0455f", 0.55),
    h: { mid: hair, lo: loOf(hair) },
    H: mix(hair, "#ffffff", 0.32),
    k: loOf(hair),
    w: mix(hair, "#ffeadc", 0.24),
    z: loOf(hair),
    v: top,
    y: { mid: hair, lo: loOf(hair) },
    g: mix(skin, hair, 0.33),
    W: mix(skin, "#fff2dd", 0.54),
    S: { mid: stripeC, lo: loOf(stripeC), band: 2, under: "sABgy" },
    t: { mid: top, lo: loOf(top), band: 2, under: "sABgy" },
    a: { mid: sleeve, lo: loOf(sleeve) },
    i: { mid: "#fbf3e6", lo: "#e8dccd", under: "s" },
    d: { mid: top, lo: loOf(top), band: 2 },
    j: { mid: oc.pants, lo: loOf(oc.pants), under: "tidb" },
    f: { mid: oc.shoes, lo: oc.shoes === "#ffffff" ? "#dcd7ea" : loOf(oc.shoes) },
    b: { mid: "#8fd0c4", lo: "#72b8ab" },
    B: { mid: "#f0c27a", lo: "#d9a75e" },
    q: { mid: hatC, lo: loOf(hatC) },
    r: hatBand,
    Q: mix(hatC, "#ffffff", 0.38),
    o: "#ffffff",
    P: mix(hatC, "#ffb9b7", 0.6),
    u: "#9b7457",
    U: "#7d5b42"
  };
  const cells = shade(K, ramps);
  if (opts.tomatoed) {
    for (const [x, y] of [[4, 4], [5, 4], [4, 5], [3, 6], [4, 7], [11, 9], [12, 9], [11, 10], [7, 14], [8, 14], [6, 15], [7, 15], [8, 15], [9, 15], [8, 16], [8, 17], [5, 18]]) {
      if (cells[y][x]) cells[y][x] = y % 3 ? "#ed6253" : "#ba4445";
    }
  }
  return { w: W, h: H, cells };
}

// src/pixel/phase.ts
var PHASES = {
  sunrise: { label: "Sunrise", sky: "#f6c1c8", world: (c) => mix(c, "#ff9fb4", 0.18), chars: (c) => mix(c, "#ff9fb4", 0.08), lit: 0.25, ui: "#2b2540" },
  day: { label: "Day", sky: "#cfe8f4", world: (c) => c, chars: (c) => c, lit: 0, ui: "#2b2540" },
  afternoon: { label: "Afternoon", sky: "#f6dba6", world: (c) => mix(c, "#ffb352", 0.16), chars: (c) => mix(c, "#ffb352", 0.07), lit: 0.1, ui: "#2b2540" },
  night: { label: "Night", sky: "#22284d", world: (c) => mix(mul(c, 0.45), "#2a3470", 0.3), chars: (c) => mix(mul(c, 0.74), "#3d4585", 0.14), lit: 0.65, ui: "#e8e6f5" }
};
var CAR_LIGHT = {
  head: "#ffe9a3",
  tail: "#ff6b6b",
  brake: "#ff8e8e",
  pool: "#80746a",
  poolCore: "#b19b76",
  tailGlow: "#774c5e"
};
var EMISSIVE = /* @__PURE__ */ new Set(["#ffe9a3", "#fff3c4", "#fffbe6", "#ffd98a", "#d9b868", "#d8d8ee", "#e9e3c6", ...Object.values(CAR_LIGHT)]);
var cache = {};
function applyPhase(g, phase) {
  if (phase === "day") return g;
  const P = PHASES[phase];
  const m = cache[phase] || (cache[phase] = { w: /* @__PURE__ */ new Map(), c: /* @__PURE__ */ new Map() });
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.cells[y][x];
    if (!c || EMISSIVE.has(c)) continue;
    const isChar = g.lay?.[y][x] === "c";
    const map = isChar ? m.c : m.w;
    let out2 = map.get(c);
    if (!out2) {
      out2 = (isChar ? P.chars : P.world)(c);
      map.set(c, out2);
    }
    g.cells[y][x] = out2;
  }
  return g;
}

// src/pixel/props.ts
var R = (...a) => {
  let s = "";
  for (let k = 0; k < a.length; k += 2) s += a[k].repeat(a[k + 1]);
  return s;
};
var FLY_A = fromRows(["w.w", ".k."], { k: "#4d4066", w: "#c9dbe6" }, "fly a");
var FLY_B = fromRows(["...", "wkw"], { k: "#4d4066", w: "#c9dbe6" }, "fly b");
var STINK = [
  fromRows([".g", "g.", "g.", ".g", ".g", "g."], { g: "#8cc06a" }, "stink a"),
  fromRows(["g.", ".g", ".g", "g.", "g.", ".g"], { g: "#8cc06a" }, "stink b")
];
var TOMATO = fromRows([
  "....gg...",
  "..rrgrr..",
  ".rhhgrrr.",
  "rhhrrrrrd",
  "rrrrrrrrd",
  ".rrrrrrd.",
  "..ddddd.."
], { g: "#588657", h: "#ffa28b", r: "#e95e50", d: "#bd4547" }, "tomato");
var POOP = fromRows(["...d...", "..dbd..", ".dbhbd.", "dbbbbbd", ".ddddd."], { d: "#7a5233", b: "#946440", h: "#b07c52" }, "poop");
var GROWL = [
  fromRows([".y.y.", "y.y.y"], { y: "#f0b35a" }, "growl a"),
  fromRows(["y.y.y", ".y.y."], { y: "#f0b35a" }, "growl b")
];
var HEART = fromRows([".a.a.", "aaaaa", "aaaaa", ".aaa.", "..a.."], { a: "#f58a9b" }, "heart");
var SPARK = fromRows(["..y..", "..y..", "yyoyy", "..y..", "..y.."], { y: "#ffd36e", o: "#fff6d8" }, "spark");
var SPARK_S = fromRows([".y.", "yoy", ".y."], { y: "#ffd36e", o: "#fff6d8" }, "spark small");
var TWINKLE = fromRows(["o"], { o: "#fff6d8" }, "twinkle");
var COIN = fromRows([".yyy.", "yoyyy", "yoyyy", "yyyyy", ".yyy."], { y: "#f6c25b", o: "#fff1b8" }, "coin");
var TREE = fromRows([
  ".....gggg.....",
  "...gggggggg...",
  "..gggGgggggg..",
  ".ggggggGggggg.",
  "ggGggggggggGgg",
  "gggggGgggggggg",
  "ggggggggGggggg",
  ".ggggggggggg..",
  "..gdggggdgg...",
  "...ddddddd....",
  "......tt......",
  "......tt......",
  "......tt......"
], { g: "#8cc47a", G: "#b0d99a", d: "#6ea463", t: "#9a7656" }, "tree");
var BUSH = fromRows(["..ggg..", ".gGggg.", "gggggGg", ".ggggg."], { g: "#8cc47a", G: "#b0d99a" }, "bush");
var FLOWERS = fromRows(["p...y", ".....", "..p.."], { p: "#f5abc9", y: "#f9df7e" }, "flowers");
var CONE = fromRows([".o.", ".w.", "ooo"], { o: "#f3955e", w: "#ffffff" }, "cone");
var LAMP = fromRows(
  ["lll", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", "ppp"],
  { l: "#fff3c4", p: "#6c6690" },
  "lamp"
);
var SHELTER = fromRows([
  R("r", 20),
  R("r", 20),
  R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1),
  ...Array(7).fill(R(".", 1, "p", 1, "g", 16, "p", 1, ".", 1)),
  R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1),
  R(".", 1, "p", 1, ".", 1, "b", 14, ".", 1, "p", 1, ".", 1),
  R(".", 1, "p", 1, ".", 1, "k", 1, ".", 12, "k", 1, ".", 1, "p", 1, ".", 1),
  R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1)
], { r: "#f3a08f", p: "#6c6690", g: "#d6ebf5", b: "#b08a66", k: "#6c6690" }, "shelter");
var SIGN = fromRows(
  ["bbbbb", "bwwwb", "bwbwb", "bwwwb", "bbbbb", "..p..", "..p..", "..p..", "..p..", "..p.."],
  { b: "#7fa8d8", w: "#ffffff", p: "#6c6690" },
  "bus sign"
);

// src/pixel/health-art.ts
function twinkle(stampAt, x, y, step, big = false) {
  const k = (step % 8 + 8) % 8;
  if (k === 1 || k === 4) stampAt(TWINKLE, x + 1, y + 1);
  else if (k === 2 || k === 3) stampAt(big ? SPARK : SPARK_S, x, y);
}
var SLOTS = [[-14, -24, 0, false], [11, -27, 3, true], [-13, -9, 5, false], [14, -13, 2, false]];
function bodyEffects(stampAt, a, cx, feetY, frame, phase = 0) {
  if (a.dirt === "sparkle") {
    const slots = a.shiny ? SLOTS : SLOTS.slice(0, 3);
    slots.forEach(([sx, sy, off, big], i) => twinkle(stampAt, cx + sx, feetY + sy, frame + off + phase * (i + 1), big && a.shiny));
  }
  if (a.dirt === "stink" || a.dirt === "poop") {
    const orbit = [[13, 0], [9, -6], [0, -8], [-9, -6], [-13, 0], [-9, 5], [0, 6], [9, 5]];
    const flies = a.dirt === "stink" ? [0, 4] : [0, 3, 5];
    flies.forEach((off, n) => {
      const [ox, oy] = orbit[(frame + off) % 8];
      stampAt((frame + n) % 2 ? FLY_A : FLY_B, cx - 1 + ox, feetY - 18 + oy);
    });
    [[-14, 0], [13, 3]].forEach(([sx, p2]) => stampAt(STINK[(frame + p2) % 2], cx + sx, feetY - 12 - (frame + p2) % 6));
  }
  if (a.face === "frown") stampAt(GROWL[frame % 2], cx + 9, feetY - 7);
}

// shared/health.ts
var MAX_METER = 3;
var isShiny = (h) => h.clean >= MAX_METER && h.fed >= MAX_METER && !h.splatted;
var FACES = ["frown", "flat", "smile", "happy"];
var DIRTS = ["poop", "stink", "none", "sparkle"];
function appearance(h) {
  if (!h) return { face: "smile", dirt: "none", shiny: false, splat: false };
  const shiny = isShiny(h);
  return { face: shiny ? "grin" : FACES[clampMeter(h.fed)], dirt: DIRTS[clampMeter(h.clean)], shiny, splat: h.splatted };
}
var clampMeter = (n) => Math.max(0, Math.min(MAX_METER, Math.round(n)));

// src/pixel/town.ts
var HW = 24;
var HH = 12;
var APEX_CUT = HH;
var ARROW = [
  fromRows(["yyyyy", ".yyy.", "..y.."], { y: "#f6c25b" }, "arrow a")
];
function slotPos(k) {
  const n = Math.floor(k / 2);
  return k % 2 === 0 ? { i: 2 + 2 * n, j: 0, face: "j", stand: [2 + 2 * n, 1] } : { i: 0, j: 3 + 2 * n, face: "i", stand: [1, 3 + 2 * n] };
}
function mapSize(slotsUsed) {
  const top = Math.ceil(slotsUsed / 2), col = Math.floor(slotsUsed / 2);
  return Math.max(7, 2 * top + 2, 2 * col + 3);
}
function layout(members2) {
  const maxSlot = members2.reduce((m, x) => Math.max(m, x.slot), 0);
  const N = mapSize(maxSlot + 1);
  return { N, W: N * 48 + 16, H: 110 + N * 24 + 22, OX: N * 24 + 8, OY: 110 };
}
var WALLS = [
  ["#f5bfa8", "#e3a08a", "#cf8a76"],
  ["#f7dc9a", "#e6c27a", "#cfa95f"],
  ["#b3dcc8", "#96c6af", "#7aae96"],
  ["#cfc0ee", "#b5a4dc", "#9c8bc6"],
  ["#a9cdee", "#8cb4dc", "#759cc6"],
  ["#f5b9cf", "#e29bb6", "#cc829e"],
  ["#d6e8a6", "#bcd28a", "#a2ba70"],
  ["#f3cfa2", "#e0b483", "#c99a68"],
  ["#bfe3e6", "#a0ccd0", "#85b4b8"],
  ["#e8c3e8", "#d2a6d2", "#ba8cba"],
  ["#f0e2b8", "#dcc999", "#c4b07e"],
  ["#c7d3f0", "#a9b8de", "#8f9fc8"]
];
var HEIGHTS = [40, 52, 46, 40, 52, 44, 48, 40, 46, 52, 42, 48];
var GROUND = {
  g: ["#addb96", "#a5d38e"],
  s: ["#efe6d6", "#e7ddcb"],
  r: ["#9692ab", "#9692ab"],
  d: ["#cfab82", "#c8a47b"],
  p: ["#e9dfcf", "#e1d6c4"]
};
function hash(a, b) {
  let h = a * 374761393 + b * 668265263 ^ 1540483477;
  h = (h ^ h >>> 13) * 1274126177;
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
var CAR_L = 12;
var CAR_W = 6;
var CAR_GAP = 15;
var CAR_MARGIN = 44;
var CAR_LANE = 30;
var carCycle = (N) => 2 * (N * 12 + CAR_MARGIN - CAR_LANE) + CAR_GAP;
function carPose(frame, N) {
  const end = N * 12 + CAR_MARGIN, leg = end - CAR_LANE, cycle = carCycle(N);
  const f = (Math.floor(frame) % cycle + cycle) % cycle;
  const incoming = f < leg;
  return {
    a: incoming ? end - f : CAR_LANE,
    b: incoming ? CAR_LANE : CAR_LANE + Math.min(f - leg, leg),
    heading: incoming ? "-i" : "+j",
    lift: f < 2 * leg && f % 4 === 0 ? 1 : 0,
    brake: incoming && f >= leg - 3,
    visible: f < 2 * leg
  };
}
var CAR = {
  body: ["#f9a493", "#e8806f", "#fcc3b6"],
  // +j face, +i face, top (soft coral)
  cabin: ["#fbb0a1", "#ec8a79", "#fdcfc4"],
  glass: ["#cfe8f5", "#b4d6ea"],
  // side glass, slanted end glass
  tire: "#59537a",
  trim: "#6a6488",
  bumper: "#efe9f6",
  plate: "#ffffff",
  headDay: "#fff2a8",
  tailDay: "#ec5a68",
  brakeDay: "#ff7480"
};
var WHEEL = fromRows([".tt.", "tttt", "tttt", ".tt."], { t: CAR.tire }, "wheel");
function drawCar(g, ox, oy, pose, night, road) {
  if (!pose.visible) return;
  const along = pose.heading[1] === "i", fwd = pose.heading[0] === "+", lift = pose.lift;
  const world = (l, w) => {
    const lo = (fwd ? l : CAR_L - l) - CAR_L / 2, wo = w - CAR_W / 2;
    return along ? [pose.a + lo, pose.b + wo] : [pose.a + wo, pose.b + lo];
  };
  const scr = (l, w, z, lf = lift) => {
    const [a, b] = world(l, w);
    return [ox + 2 * (a - b), oy + a + b - z - lf];
  };
  const quad = (c, ...v) => fillPoly(g, v.map((p) => scr(...p)), c, null);
  const sideCol = (cols) => along ? cols[0] : cols[1];
  const endCol = (cols) => along ? cols[1] : cols[0];
  const endL = fwd ? CAR_L : 0;
  if (night) {
    const light = blank(g.w, g.h);
    const flat = (color, pts) => fillPoly(
      light,
      pts.map(([l, w]) => scr(l, w, 0, 0)),
      color,
      null
    );
    flat(CAR_LIGHT.pool, [[12, 0], [23, -2], [23, 8], [12, 6]]);
    flat(CAR_LIGHT.poolCore, [[12, 1], [18, 0], [18, 6], [12, 5]]);
    flat(CAR_LIGHT.tailGlow, [[0, 1], [-4, 0], [-4, 6], [0, 5]]);
    for (let y = Math.max(0, Math.floor(oy + pose.a + pose.b - 32)); y < Math.min(g.h, oy + pose.a + pose.b + 32); y++) {
      for (let x = Math.max(0, Math.floor(ox + 2 * (pose.a - pose.b) - 64)); x < Math.min(g.w, ox + 2 * (pose.a - pose.b) + 64); x++) {
        const color = light.cells[y][x];
        if (!color) continue;
        const a = ((x + 0.5 - ox) / 2 + y + 0.5 - oy) / 2;
        const b = (y + 0.5 - oy - (x + 0.5 - ox) / 2) / 2;
        if (a >= road.aLo && a < road.aHi && b >= road.bLo && b < road.bHi && (a < 36 || b < 36)) put(g, x, y, color, null);
      }
    }
  }
  const box = (l0, l1, w0, w1, z0, z1, cols) => {
    quad(sideCol(cols), [l0, w1, z0], [l1, w1, z0], [l1, w1, z1], [l0, w1, z1]);
    const le = fwd ? l1 : l0;
    quad(endCol(cols), [le, w0, z0], [le, w1, z0], [le, w1, z1], [le, w0, z1]);
    quad(cols[2], [l0, w0, z1], [l1, w0, z1], [l1, w1, z1], [l0, w1, z1]);
  };
  box(0, CAR_L, 0, CAR_W, 1, 7, CAR.body);
  for (const l of [3, 9]) {
    const [x, y] = scr(l, CAR_W, 1.5, 0);
    stamp(g, WHEEL, Math.round(x) - 2, Math.round(y) - 2, null);
  }
  const front = fwd;
  const lamp = front ? night ? CAR_LIGHT.head : CAR.headDay : night ? pose.brake ? CAR_LIGHT.brake : CAR_LIGHT.tail : pose.brake ? CAR.brakeDay : CAR.tailDay;
  quad(CAR.bumper, [endL, 0, 1], [endL, CAR_W, 1], [endL, CAR_W, 2.4], [endL, 0, 2.4]);
  quad(CAR.trim, [endL, 0.3, 2.4], [endL, CAR_W - 0.3, 2.4], [endL, CAR_W - 0.3, 6.6], [endL, 0.3, 6.6]);
  quad(CAR.plate, [endL, 2.7, 2.8], [endL, 3.3, 2.8], [endL, 3.3, 4.2], [endL, 2.7, 4.2]);
  for (const [w0, w1] of [[0.5, 2.4], [3.6, 5.5]]) quad(lamp, [endL, w0, 3.2], [endL, w1, 3.2], [endL, w1, 6], [endL, w0, 6]);
  const cb = 0.5, cw = 5.5, lb = front ? 9 : 3, lt = front ? 8 : 4;
  quad(sideCol(CAR.cabin), [3, cw, 7], [9, cw, 7], [8, cw, 12], [4, cw, 12]);
  quad(endCol(CAR.cabin), [lb, cb, 7], [lb, cw, 7], [lt, cw, 12], [lt, cb, 12]);
  quad(CAR.cabin[2], [4, cb, 12], [8, cb, 12], [8, cw, 12], [4, cw, 12]);
  quad(CAR.glass[0], [3.8, cw, 8], [5.7, cw, 8], [5.7, cw, 11], [4.3, cw, 11]);
  quad(CAR.glass[0], [6.3, cw, 8], [8.2, cw, 8], [7.7, cw, 11], [6.3, cw, 11]);
  const t = (k) => [lb + (lt - lb) * k, 7 + 5 * k];
  quad(CAR.glass[1], [t(0.22)[0], 1, t(0.22)[1]], [t(0.22)[0], 5, t(0.22)[1]], [t(0.8)[0], 5, t(0.8)[1]], [t(0.8)[0], 1, t(0.8)[1]]);
}
function drawTown(members2, frame, phase, billboard = "YOUR TOWN YOUR WORDS") {
  const L = layout(members2);
  const { N, W: W2, H: H2, OX, OY } = L;
  const P = (i, j) => [OX + (i - j) * HW, OY + (i + j) * HH];
  const up = (p, h) => [p[0], p[1] - h];
  const add = (p, dx, dy) => [p[0] + dx, p[1] + dy];
  const center = (i, j) => P(i + 0.5, j + 0.5).map(Math.round);
  const g = blank(W2, H2, null, true);
  const night = phase === "night";
  const bySlot = new Map(members2.map((m) => [m.slot, m]));
  const homeTiles = /* @__PURE__ */ new Map();
  for (const m of members2) {
    const s = slotPos(m.slot);
    homeTiles.set(`${s.i},${s.j}`, m);
  }
  const fountain = Math.floor((N + 3) / 2);
  const busI = N - 2, busJ = 3;
  const tile = (i, j) => {
    const home = homeTiles.get(`${i},${j}`);
    if (home && home.status === "bus") return "d";
    if (j === 1 && i >= 1 || i === 1 && j >= 1) return "s";
    if (j === 2 && i >= 2 || i === 2 && j >= 2) return "r";
    if (Math.abs(i - fountain) + Math.abs(j - fountain) <= 1 && i > 2 && j > 2) return "p";
    return "g";
  };
  for (let i = 0; i < N; i++) fillPoly(g, [P(i, N), P(i + 1, N), add(P(i + 1, N), 0, 12), add(P(i, N), 0, 12)], "#c19a72");
  for (let j = 0; j < N; j++) fillPoly(g, [P(N, j), P(N, j + 1), add(P(N, j + 1), 0, 12), add(P(N, j), 0, 12)], "#a07c5c");
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = tile(i, j);
    fillPoly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], GROUND[k][(i + j) % 2]);
  }
  for (let y = OY; y < OY + APEX_CUT; y++) g.cells[y].fill(null);
  for (let i = 3; i < N; i++) {
    const c = center(i, 2);
    fillPoly(g, [add(c, -6, -3), add(c, -2, -3), add(c, 6, 1), add(c, 2, 1)], "#f3ecdc");
  }
  for (let j = 3; j < N; j++) {
    const c = center(2, j);
    fillPoly(g, [add(c, -6, 1), add(c, 2, -3), add(c, 6, -3), add(c, -2, 1)], "#f3ecdc");
  }
  const lamps = [];
  for (let i = 3; i < N; i += 4) lamps.push([i, 1]);
  for (let j = 4; j < N; j += 4) lamps.push([1, j]);
  if (night) for (const [i, j] of lamps) {
    const c = center(i, j);
    fillPoly(g, [add(c, 10, -4), add(c, 22, 2), add(c, 10, 8), add(c, -2, 2)], "#ffd98a");
  }
  for (const m of members2) if (m.status === "bus") {
    const s = slotPos(m.slot), c = center(s.i, s.j);
    for (const [dx, dy] of [[-10, -4], [8, -2], [-2, 4]]) stamp(g, CONE, c[0] + dx, c[1] + dy, m.id);
  }
  for (const m of members2) if (m.status === "in" && appearance(m.health).dirt === "poop") {
    const [si, sj] = slotPos(m.slot).stand, c = center(si, sj);
    for (const [dx, dy] of [[-18, 2], [12, 5], [-6, 8]]) stamp(g, POOP, c[0] + dx, c[1] + dy - 4, m.id);
  }
  const things = [];
  const litChance = PHASES[phase].lit;
  if (billboard !== null) things.push({ d: 0, k: 0, draw: () => {
    const board = billboardGrid(billboard);
    stamp(g, board, OX - 54, OY + APEX_CUT - board.h);
  } });
  for (const m of members2) {
    if (m.status !== "in") continue;
    const s = slotPos(m.slot);
    things.push({ d: s.i + s.j, k: 0, draw: () => building(m, s) });
  }
  function building(m, s) {
    const a = 1 / 12, h = HEIGHTS[m.slot % HEIGHTS.length], walls = WALLS[m.slot % WALLS.length], who = m.id;
    const T = P(s.i + a, s.j + a), Rr = P(s.i + 1 - a, s.j + a), B = P(s.i + 1 - a, s.j + 1 - a), Lp = P(s.i + a, s.j + 1 - a);
    fillPoly(g, [Lp, B, up(B, h), up(Lp, h)], walls[0], who);
    fillPoly(g, [B, Rr, up(Rr, h), up(B, h)], walls[1], who);
    fillPoly(g, [up(T, h), up(Rr, h), up(B, h), up(Lp, h)], walls[2], who);
    const T2 = up(T, h), R2 = up(Rr, h), B2 = up(B, h), L2 = up(Lp, h);
    fillPoly(g, [add(T2, 0, 2), add(R2, -4, 0), add(B2, 0, -2), add(L2, 4, 0)], mul(walls[2], 0.92), who);
    const rb = { i: s.i + 0.375, j: s.j + 0.375 };
    const rbT = up(P(rb.i, rb.j), h), rbR = up(P(rb.i + 0.25, rb.j), h), rbB = up(P(rb.i + 0.25, rb.j + 0.25), h), rbL = up(P(rb.i, rb.j + 0.25), h);
    fillPoly(g, [rbL, rbB, up(rbB, 5), up(rbL, 5)], "#ddd6c8", who);
    fillPoly(g, [rbB, rbR, up(rbR, 5), up(rbB, 5)], "#c3bbac", who);
    fillPoly(g, [up(rbT, 5), up(rbR, 5), up(rbB, 5), up(rbL, 5)], "#f0eade", who);
    const facePoly = (origin2, dir, st, z, w, hgt) => {
      const sy = dir === "j" ? 1 : -1, p = add(origin2, st, sy * st / 2 - z);
      return [p, add(p, w, sy * w / 2), add(p, w, sy * w / 2 - hgt), add(p, 0, -hgt)];
    };
    let n = 0;
    for (const [origin2, dir] of [[Lp, "j"], [B, "i"]]) {
      for (let z = 5; z + 12 < h; z += 14) {
        n++;
        if (dir === s.face && z < 14) continue;
        const lit = hash(m.slot * 31 + n, 7) < litChance;
        fillPoly(g, facePoly(origin2, dir, 4, z, 12, 10), "#6a6488", who);
        fillPoly(g, facePoly(origin2, dir, 6, z + 2, 8, 6), lit ? "#ffe9a3" : "#c8e6f2", who);
        fillPoly(g, facePoly(origin2, dir, 10, z + 2, 0.01, 6), "#6a6488", who);
      }
    }
    const origin = s.face === "j" ? Lp : B;
    fillPoly(g, facePoly(origin, s.face, 6, 0, 8, 14), "#6a6488", who);
    fillPoly(g, facePoly(origin, s.face, 8, 0, 4, 12), "#9a7656", who);
    fillPoly(g, facePoly(origin, s.face, 2, 15, 16, 3), mix(walls[2], "#f3a08f", 0.6), who);
  }
  const reserved = /* @__PURE__ */ new Set(["0,0", "0,1", "1,0", "1,1"]);
  for (let k = 0; k < 12; k++) {
    const s = slotPos(k);
    if (bySlot.has(k)) reserved.add(`${s.i},${s.j}`);
  }
  reserved.add(`${busI},${busJ}`);
  reserved.add(`${busI - 1},${busJ}`);
  reserved.add(`${busI - 2},${busJ}`);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (i + j === 0 || tile(i, j) !== "g" || reserved.has(`${i},${j}`)) continue;
    const edge = j === 0 || i === 0;
    const r = hash(i, j);
    const c = center(i, j);
    if (edge ? r < 0.85 : r < 0.22) things.push({ d: i + j, k: 1, draw: () => stamp(g, TREE, c[0] - 7, c[1] - 11) });
    else if (r < (edge ? 0.95 : 0.4)) things.push({ d: i + j, k: 1, draw: () => stamp(g, BUSH, c[0] - 3, c[1] - 2) });
    else if (r < 0.55) stamp(g, FLOWERS, c[0] - 2, c[1] - 1);
  }
  for (const [i, j] of lamps) things.push({ d: i + j + 0.3, k: 1, draw: () => {
    const c = center(i, j);
    stamp(g, LAMP, c[0] + 9, c[1] - 14);
  } });
  things.push({ d: fountain * 2, k: 1, draw: () => {
    const c = center(fountain, fountain);
    const diamond = (rx, ry, z, color) => fillPoly(g, [add(c, 0, -ry - z), add(c, rx, -z), add(c, 0, ry - z), add(c, -rx, -z)], color);
    const basin = (rx, ry, bottom, top) => {
      fillPoly(g, [add(c, -rx, -top), add(c, 0, ry - top), add(c, 0, ry - bottom), add(c, -rx, -bottom)], "#c4b8cb");
      fillPoly(g, [add(c, 0, ry - top), add(c, rx, -top), add(c, rx, -bottom), add(c, 0, ry - bottom)], "#a99bb8");
      diamond(rx, ry, top, "#f2e5df");
    };
    basin(18, 9, 0, 6);
    diamond(14, 7, 6, "#78b9d0");
    diamond(11, 5, 6, "#a9deea");
    for (const [dx, dy] of [[-8, -5], [-7, -5], [6, -4], [7, -4], [-2, -2], [-1, -2]])
      put(g, c[0] + dx, c[1] + dy, "#d9f2f2");
    fillPoly(g, [add(c, -3, -6), add(c, 0, -4), add(c, 0, -14), add(c, -3, -16)], "#ddd0dc");
    fillPoly(g, [add(c, 0, -4), add(c, 3, -6), add(c, 3, -16), add(c, 0, -14)], "#b8abc5");
    basin(8, 4, 13, 16);
    diamond(6, 3, 16, "#8acbdc");
    for (const [dx, dy, len] of [[-5, -14, 6], [4, -14, 5]])
      for (let y = 0; y < len; y++) put(g, c[0] + dx, c[1] + dy + y, y % 3 === frame % 3 ? "#e2f5f5" : "#9edbe8");
    const jet = frame % 2 ? [[0, -17], [0, -18], [0, -19], [0, -20], [-1, -21], [1, -21], [-3, -19], [3, -19]] : [[0, -17], [0, -18], [0, -19], [0, -20], [0, -21], [-1, -22], [1, -22], [-3, -20], [3, -20]];
    jet.forEach(([dx, dy]) => put(g, c[0] + dx, c[1] + dy, "#e2f5f5"));
  } });
  for (const side of [-1, 1]) things.push({ d: fountain * 2 + 1, k: 1, draw: () => {
    const c = center(fountain + (side === 1 ? 1 : 0), fountain + (side === -1 ? 1 : 0));
    const point = (l, w, z) => [c[0] + side * 2 * (w - l), c[1] + l + w - z];
    const box = (l0, l1, w0, w1, z0, z1, colors) => {
      fillPoly(g, [point(l0, w1, z0), point(l1, w1, z0), point(l1, w1, z1), point(l0, w1, z1)], colors[0]);
      fillPoly(g, [point(l1, w0, z0), point(l1, w1, z0), point(l1, w1, z1), point(l1, w0, z1)], colors[1]);
      fillPoly(g, [point(l0, w0, z1), point(l1, w0, z1), point(l1, w1, z1), point(l0, w1, z1)], colors[2]);
    };
    const red = ["#ce6876", "#b65369", "#f29498"];
    const legs = ["#9b7d96", "#816b89", "#b697ac"];
    for (const l of [-3, 2]) for (const w of [-1, 1]) box(l, l + 1, w, w + 1, 0, 4, legs);
    box(-4, 4, -2, 2, 4, 5, red);
    fillPoly(g, [point(-4, 0, 5), point(4, 0, 5), point(4, 1, 5), point(-4, 1, 5)], "#e67e89");
    for (const l of [-3, 2]) box(l, l + 1, 1, 2, 5, 10, legs);
    box(-4, 4, 1, 2, 6, 8, red);
    box(-4, 4, 1, 2, 9, 11, red);
  } });
  const busC = center(busI, busJ);
  things.push({ d: busI + busJ - 0.2, k: 1, draw: () => {
    stamp(g, SHELTER, busC[0] - 10, busC[1] - 16);
    stamp(g, SIGN, busC[0] + 14, busC[1] - 12);
  } });
  const pose = carPose(frame, N);
  const carAt = P(pose.a / 12, pose.b / 12);
  if (pose.visible) things.push({ d: (pose.a + pose.b) / 12 + 0.05, k: 2, draw: () => drawCar(g, OX, OY, pose, night, { aLo: 24, aHi: N * 12, bLo: 24, bHi: N * 12 }) });
  const anchors = {};
  const waiting = members2.filter((m) => m.status === "bus").sort((a, b) => a.slot - b.slot);
  for (const m of members2) {
    let ci, cj, d;
    if (m.status === "bus") {
      const q = waiting.indexOf(m);
      ci = busI - q % 6 * 0.55;
      cj = busJ + 0.15 + Math.floor(q / 6) * 0.6;
      d = ci + cj + 0.2;
    } else {
      [ci, cj] = slotPos(m.slot).stand;
      d = ci + cj + 0.1;
    }
    const c = m.status === "bus" ? P(ci + 0.5, cj + 0.5).map(Math.round) : center(ci, cj);
    const app = appearance(m.status === "in" ? m.health : null);
    const ph = m.slot * 5;
    const content = (app.dirt === "none" || app.dirt === "sparkle") && app.face !== "flat" && app.face !== "frown";
    const dy = content && (frame + ph) % 14 < 2 ? -1 : 0;
    const blink = (frame + m.slot * 7) % 19 === 0;
    anchors[m.id] = { x: c[0], y: c[1] - 30 };
    things.push({ d, k: 3, draw: () => {
      const ch = character(m.look, { tomatoed: app.splat, face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", blink });
      stamp(g, ch, c[0] - 8, c[1] - 22 + dy, m.id, "c");
      if (m.highlight) stamp(g, ARROW[0], c[0] - 2, c[1] - 30 + (frame % 6 < 3 ? 0 : -1), m.id, "c");
      bodyEffects((sprite, x, y) => stamp(g, sprite, x, y, m.id, "c"), app, c[0], c[1], frame, ph);
    } });
  }
  things.sort((a, b) => a.d - b.d || a.k - b.k).forEach((t) => t.draw());
  const tinted = applyPhase(g, phase);
  if (night && billboard !== null) {
    const board = billboardGrid(billboard);
    const face = { ...board, h: board.h - 46, cells: board.cells.slice(0, board.h - 46) };
    stamp(tinted, face, OX - 54, OY + APEX_CUT - board.h);
  }
  return { grid: tinted, L, anchors, car: { x: carAt[0], y: carAt[1], pose } };
}

// design/billboard-options/build.ts
import { writeFileSync } from "node:fs";
var out = decodeURIComponent(new URL(".", import.meta.url).pathname);
var members = Array.from({ length: 12 }, (_, i) => ({ id: String(i), slot: i, status: "in", health: { clean: 3, fed: 3, splatted: false }, look: { ...DEFAULT_LOOK, hair: HAIRSTYLES[i], top: TOP_COLORS[i % 8], skin: SKINS[i % 6], hairColor: HAIR_COLORS[i % 8] } }));
function sign(lines, w, accent, side = 1) {
  const h = lines.length * 9 + 8, face = blank(w, h);
  rect(face, 0, 0, w, h, accent);
  rect(face, 2, 2, w - 4, h - 5, "#fbf3e6");
  rect(face, 3, h - 3, w - 6, 2, "#e29bb6");
  lines.forEach((s, i) => {
    const t = textGrid(s, "#6c6690");
    if (t.w > w - 8) throw Error("Text overflow " + s);
    stamp(face, t, Math.floor((w - t.w) / 2), 4 + i * 9);
  });
  const g = blank(w + 3, h + Math.ceil(w / 2) + 10);
  const offset = side === 1 ? 0 : Math.floor(w / 2);
  for (const x of [7, w - 10]) {
    const y = h + Math.floor(side * x / 2) + offset - 1;
    rect(g, x, y, 3, 10, "#a87650");
    rect(g, x, y, 1, 10, "#e0b483");
  }
  for (let y = 0; y < face.h; y++) for (let x = 0; x < w; x++) if (face.cells[y][x]) put(g, x, y + Math.floor(side * x / 2) + offset, face.cells[y][x]);
  for (let x = 0; x < w; x++) put(g, x, h + Math.floor(side * x / 2) + offset, "#9c8bc6");
  return g;
}
var data = [];
for (const count of [4, 12]) for (const mode of ["welcome", "message"]) for (let option = 0; option < 3; option++) {
  const base = drawTown(members.slice(0, count), 20, "day", null);
  const g = base.grid;
  const { OX, OY, N } = base.L;
  const specs = option === 0 ? [{ lines: mode === "welcome" ? ["WELCOME TO", "CLOVER"] : ["DRINK", "WATER"], w: 66, c: "#b5a4dc", x: OX - 43, y: OY - 61, side: 1 }] : option === 1 ? [
    { lines: mode === "welcome" ? ["WELCOME"] : ["DRINK"], w: 50, c: "#a0ccd0", x: OX - 74, y: OY + 94, side: 1 },
    { lines: mode === "welcome" ? ["TO CLOVER"] : ["WATER"], w: 58, c: "#f5b9cf", x: OX + 18, y: OY + 105, side: -1 }
  ] : [{ lines: mode === "welcome" ? ["WELCOME", "TO CLOVER"] : ["DRINK", "WATER"], w: 58, c: "#a0ccd0", x: OX - (N - 1) * 24 + 72, y: OY + (N - 1) * 12 + 13, side: -1 }];
  let touchedOwned = 0;
  const regions = [];
  for (const s of specs) {
    let b = sign(s.lines, s.w, s.c, s.side);
    if (option === 0) {
      const tall = blank(b.w, 100);
      for (const x of [7, s.w - 10]) {
        const bottom = OY + Math.max(12, Math.ceil(Math.abs(s.x + x - OX) / 2)) + 3 - s.y;
        rect(tall, x, 30, 3, bottom - 30, "#a87650");
        rect(tall, x, 30, 1, bottom - 30, "#e0b483");
      }
      stamp(tall, b, 0, 0);
      b = tall;
    }
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y][x] && g.own?.[s.y + y]?.[s.x + x] != null) touchedOwned++;
    stamp(g, b, s.x, s.y);
    regions.push({ x: s.x, y: s.y, w: b.w, h: b.h });
  }
  if (touchedOwned) throw Error(`Owned overlap ${count} ${mode} ${option}: ${touchedOwned}`);
  const x0 = Math.min(...regions.map((r) => r.x)), y0 = Math.min(...regions.map((r) => r.y));
  const x1 = Math.max(...regions.map((r) => r.x + r.w)), y1 = Math.max(...regions.map((r) => r.y + r.h));
  data.push({ count, mode, option, grid: { w: g.w, h: g.h, cells: g.cells }, focus: { x: Math.floor((x0 + x1) / 2), y: Math.floor((y0 + y1) / 2) }, regions });
}
writeFileSync(out + "scenes.json", JSON.stringify(data));
console.log("12 scenes; zero covered home/resident cells.");
