/* 8 x 8 pixel icons, checkboxes, day dots and the app icon. */
import { blank, fillPoly, fromRows, stamp, type Grid } from "./grid";

export const INK = "#2b2540";
const ICONS: Record<string, string[]> = {
  walk: ["...oo...", "...oo...", "..oooo..", ".o.oo.o.", "...oo...", "..o..o..", "..o...o.", ".o....o."],
  run: ["....oo..", "....oo..", "..oooo.o", ".o.oo...", "...ooo..", "..o...o.", ".o.....o", "o......."],
  lift: ["........", "o......o", "oooooooo", "o..oo..o", "...oo...", "..oooo..", "..o..o..", "..o..o.."],
  yoga: ["...oo...", "...oo...", "o.oooo.o", ".o.oo.o.", "...oo...", "...oo...", "..o..o..", "oo....oo"],
  book: ["........", ".oo..oo.", "o..oo..o", "o..oo..o", "o..oo..o", "o..oo..o", ".oooooo.", "........"],
  pen: ["......oo", ".....o.o", "....o.o.", "...o.o..", "..o.o...", ".oo.....", ".o......", "o......."],
  drop: ["...o....", "...o....", "..ooo...", ".ooooo..", ".ooooo..", ".ooooo..", "..ooo...", "........"],
  moon: ["..ooo...", ".oo.....", "oo......", "oo......", "oo......", ".oo...o.", "..ooooo.", "........"],
  plus: ["........", "...oo...", "...oo...", ".oooooo.", ".oooooo.", "...oo...", "...oo...", "........"],
  star: ["...oo...", "...oo...", "oooooooo", ".oooooo.", "..oooo..", ".oo..oo.", ".o....o.", "........"],
  bell: ["...oo...", "..oooo..", ".oooooo.", ".oooooo.", ".oooooo.", "oooooooo", "........", "...oo..."],
  note: ["....oooo", "....o..o", "....o..o", "....o..o", "..ooo.oo", ".oooooooo".slice(0, 8), ".ooo....", "........"],
  speaker: ["...o....", "..oo..o.", "oooo.o..", "oooo.o.o", "oooo.o.o", "oooo.o..", "..oo..o.", "...o...."],
  home: ["...oo...", "..oooo..", ".oooooo.", "oooooooo", ".o....o.", ".o.oo.o.", ".o.oo.o.", ".oooooo."],
  refresh: ["..oooo.o", ".oo..ooo", ".o...ooo", ".....ooo", "ooo.....", "ooo...o.", "ooo..oo.", "o.oooo.."],
  gear: ["...oo...", ".o.oo.o.", "..oooo..", "ooo..ooo", "ooo..ooo", "..oooo..", ".o.oo.o.", "...oo..."],
  x: ["oo....oo", "ooo..ooo", ".oooooo.", "..oooo..", "..oooo..", ".oooooo.", "ooo..ooo", "oo....oo"],
  share: ["......o.", ".....ooo", "....o.o.", "...o..o.", "o.o...o.", "o.....o.", "o.....o.", "ooooooo."],
  phone: [".oooooo.", ".o....o.", ".o....o.", ".o....o.", ".o....o.", ".o....o.", ".oooooo.", ".ooo.oo."],
  check: ["........", ".......o", "......oo", "o....oo.", "oo..oo..", ".oooo...", "..oo....", "........"],
};
export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS);
export const icon = (k: string, color = INK): Grid => fromRows(ICONS[k] || ICONS.star, { o: color }, `icon ${k}`);

export const HISTORY_BOOK = fromRows([
  "..ddddddddd.",
  ".dpppppppppd",
  ".dvsllllllpd",
  ".dvsllllllpd",
  ".dvspppppppd",
  ".dvspppppppd",
  ".dvspppppppd",
  ".dvvvvvvvvvd",
  ".dllllllllld",
  "..ddddddyydd",
  "........yy..",
], { d: "#594774", v: "#977abd", p: "#c8afe3", s: "#e7d5f7", l: "#fff1d5", y: "#e8935e" }, "history book");

export const SHOP = fromRows([
  "...rrrrrrrrrr...",
  "..rrwwrrwwrrww..",
  ".rrrwwrrwwrrwww.",
  ".rrrwwrrwwrrwww.",
  "..bbbbbbbbbbbb..",
  "..bggggbbblllb..",
  "..bggggbbblllb..",
  "..bbbbbbbblllb..",
  ".bbbbbbbbbbbbbb.",
], { r: "#d96a66", w: "#fff0ca", b: "#805847", g: "#a4d4ce", l: "#d6ac82" }, "shop");

export const DOLLAR_BILL = fromRows([
  ".dddddddddddddd.",
  "dmmllllmllllmmmd",
  "dmlllmdddllllmmd",
  "dllmlldllllmllld",
  "dllmllmdmllmllld",
  "dllmlllldllmllld",
  "dmmllldddmlllmmd",
  "dmmmlllmllllmmmd",
  ".dddddddddddddd.",
], { d: "#305f4c", m: "#81bc88", l: "#c9e7a4" }, "dollar bill");

/** Top bar icons: every HUD tool is drawn on a 12 x 12 grid so they all fill the same 36 px box at 3x. */
export const HUD_SHOP = fromRows([
  ".rrrrrrrrrr.",
  "rrwwrrrrwwrr",
  "rrwwrrrrwwrr",
  "rrwwrrrrwwrr",
  ".bbbbbbbbbb.",
  ".bggggbbllb.",
  ".bggggbbllb.",
  ".bggggbbllb.",
  ".bbbbbbbllb.",
  ".bbbbbbbbbb.",
  "bbbbbbbbbbbb",
  "............",
], { r: "#d96a66", w: "#fff0ca", b: "#805847", g: "#a4d4ce", l: "#d6ac82" }, "shop");
/** Rotate a grid by sampling each output cell's center (nearest neighbor: every cell stays one solid color). */
export function rotateGrid(src: Grid, deg: number, N: number): Grid {
  const g = blank(N, N, null);
  const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2;
    const sx = dx * ca + dy * sa + src.w / 2, sy = -dx * sa + dy * ca + src.h / 2;
    const ix = Math.floor(sx), iy = Math.floor(sy);
    if (ix >= 0 && iy >= 0 && ix < src.w && iy < src.h) g.cells[y][x] = src.cells[iy][ix];
  }
  return g;
}
/** The same dollar bill as the BUX shower, turned about 40 degrees so it fits the square HUD box (18 x 18 cells at 2x). */
export const HUD_BUX = rotateGrid(DOLLAR_BILL, -40, 18);

export function checkbox(on: boolean, empty = "#fffaf0"): Grid {
  const g = blank(9, 9);
  for (let k = 0; k < 9; k++) { g.cells[0][k] = INK; g.cells[8][k] = INK; g.cells[k][0] = INK; g.cells[k][8] = INK; }
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) g.cells[y][x] = on ? "#7fbf73" : empty;
  if (on) for (const [x, y] of [[2, 4], [3, 5], [4, 6], [5, 5], [6, 4], [6, 3], [7, 2], [3, 4], [4, 5], [5, 4]]) g.cells[y][x] = "#ffffff";
  return g;
}

/** One square per day: f = full, p = partial, x = zero, t = today (empty), . = future. */
export function dayRow(states: string, size = 6, gap = 2): Grid {
  const n = states.length;
  const g = blank(n * (size + gap) - gap, size);
  [...states].forEach((s, i) => {
    const x0 = i * (size + gap);
    const fill = s === "f" ? "#7fbf73" : s === "p" ? "#f6c25b" : s === "x" ? "#ef6b7f" : null;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      if (fill) g.cells[y][x0 + x] = fill;
      else if (edge) g.cells[y][x0 + x] = s === "t" ? INK : "#cfc6de";
    }
  });
  return g;
}

const fullHeart = fromRows(
  [".rr.rr.", "rhrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  { r: "#de5269", h: "#ffc4cd" }, "full health heart"
);
const emptyHeart = fromRows(
  [".ee.ee.", "e..e..e", "e.....e", ".e...e.", "..e.e..", "...e..."],
  { e: "#a398a9" }, "empty health heart"
);

export function healthHearts(bars: number): Grid {
  const meter = blank(25, 6);
  for (let i = 0; i < 3; i++) stamp(meter, i < 3 - bars ? fullHeart : emptyHeart, i * 9, 0);
  return meter;
}

/** App icon: a little house on butter yellow with a tiny Softserve face in the window. 16 x 16. */
export function appIcon(): Grid {
  const g = blank(16, 16, "#f6c25b");
  fillPoly(g, [[2, 8.5], [8, 2.5], [14, 8.5]], "#f3a08f");
  for (let y = 8; y < 14; y++) for (let x = 4; x < 12; x++) g.cells[y][x] = "#fffaf0";
  for (let y = 10; y < 14; y++) for (let x = 7; x < 9; x++) g.cells[y][x] = "#9a7656";
  g.cells[10][5] = "#93c5ef"; g.cells[10][10] = "#93c5ef"; g.cells[11][5] = "#93c5ef"; g.cells[11][10] = "#93c5ef";
  return g;
}

/** A square avatar crop: a character's head and shoulders on a tile color. */
export function headCrop(char: Grid, bg = "#efe6d4", rows = 16): Grid {
  const g = blank(char.w, rows, bg);
  for (let y = 0; y < rows; y++) for (let x = 0; x < char.w; x++) if (char.cells[y][x]) g.cells[y][x] = char.cells[y][x];
  return g;
}

export { fromRows };

export const INVENTORY_SACK = fromRows([
  "...hh..hh...",
  "...shhhhs...",
  "....ssss....",
  "...tttttt...",
  "....thsst...",
  "...hhhssss..",
  "..hhlhhssss.",
  ".hhlhhhssssd",
  ".hhhhhsssssd",
  ".shhhssssssd",
  "..sssssssdd.",
  "...ddddddd..",
], { h: "#dda567", l: "#f6cf91", s: "#bf8458", d: "#9b674e", t: "#82654c" }, "inventory sack");
