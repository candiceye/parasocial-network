/* The inside of someone's home, in the same tilted view as the town: a small cutaway room.
   Every home starts with a mattress on the floor, walls in the house's own color and a wooden
   floor. Everything else comes from the furniture shop: furniture and pets each have one fixed
   spot, and one wall and one floor are in use at a time. */
import { blank, fillPoly, fromRows, put, stamp, type Cell, type Grid, type Pt } from "./grid";
import { character, type Look } from "./character";
import { mix, mul } from "./color";
import { LADIES, type LadyPalette } from "./painted-lady";
import { FLY_A, HEART, POOP, SHRUB, STINK } from "./props";
import { petDog } from "./dog";
import { appearance, type Health } from "../../shared/health";
import { kindOf, type Furniture, type HomeLayout, type Placement } from "../../shared/furniture";

// The room is 3.5 floor tiles each way. That is as wide as a phone can show at 2x, the same size as the town.
// The walls are tall, like the houses outside: three times as high as the person who lives there.
const N = 3.5, HW = 24, HH = 12, WALL = 72;
export const ROOM_W = N * 48 + 2, ROOM_H = WALL + N * 24 + 14;
const OX = ROOM_W / 2, OY = WALL + 3;
const WOOD = ["#c99a68", "#a87650", "#e0b483"], TABLE = ["#b98a5c", "#9a6d48", "#d1a674"];
/** Where the rug lies: [i0, i1, j0, j1]. Its owner stands in the middle of it. */
const RUG = [1.25, 2.75, 1.25, 2.5], STAND: [number, number] = [2.0, 1.9];
/** Window and door frames: one cell thick, in a light trim color (the style has no dark outlines). */
const FRAME = "#fffaf0";
/** Two tall windows side by side in the left wall, each as [j0, j1], and how high their glass starts and ends. */
const WINDOWS: [number, number][] = [[0.84, 1.58], [1.86, 2.6]], SILL = 21, HEAD = WALL - 11;
/** The door in the right wall, as [i0, i1], how tall it is, and how tall the small window over it is. */
const DOOR: [number, number] = [2.72, 3.24], DOOR_H = 40, TRANSOM = 9;
const GLASS = { day: "#cfe8f5", night: "#2b3270", glint: "#eef8fd", star: "#fff6d8" };
/** Where the framed heart hangs, past the windows: [j0, j1]. */
const PICTURE: [number, number] = [2.84, 3.24];
/** A little house, for the round button that leads inside. */
export const HOME_ICON = fromRows([".....rr.....", "....rrrr....", "...rrrrrr...", "..rrrrrrrr..", ".rrrrrrrrrr.", "..wwwwwwww..", "..wwwddwbw..", "..wwwddwbw..", "..wwwddwww..", "..wwwddwww.."],
  { r: "#e8806f", w: "#fff6ea", d: "#4f9d9a", b: "#a9d5ee" }, "home icon");

const CAT_ROWS = ["o.....o..", "oo...oo..", "ooooooo..", "okoooko..", "ooopooo..", ".ooooo..o", ".owwwo..d", ".owwwo.oo", ".ooooooo."];
// Noses match the coat: pink on the orange cat, near black on the black cat, charcoal on the grey cat.
const CATS = {
  cat: fromRows(CAT_ROWS, { o: "#f0a35e", d: "#d98a48", k: "#2b2540", p: "#f58a9b", w: "#fff6ea" }, "orange cat"),
  cat_black: fromRows(CAT_ROWS, { o: "#3d3550", d: "#2b2540", k: "#f9df7e", p: "#231e36", w: "#4a4162" }, "black cat"),
  cat_grey: fromRows(CAT_ROWS.map(r => [...r].reverse().join("")), { o: "#a9a6b8", d: "#8a8799", k: "#2b2540", p: "#5f5c70", w: "#ffffff" }, "grey cat"),
};

// Siamese: a cream coat with dark points (x) on the ears, face, paws and tail, blue eyes and a dark nose.
const SIAMESE = fromRows(["x.....x..", "xx...xx..", "ooxxxoo..", "okxxxko..", "ooxpxoo..", ".ooooo..x", ".ooooo..x", ".ooooo.xx", ".xxoxxxx."],
  { o: "#f3e6cf", x: "#6b4a3a", k: "#5b9fd6", p: "#3f2a22" }, "siamese cat");
// Luigi, a little chef statue: floppy white hat, mustache, big smile, red neckerchief, white coat with
// buttons and dark cuffs, one hand held out and the other raised in a wave.
const LUIGI_ROWS = [
  "....www......",
  "...wwwww.....",
  "...wwwwws....",
  "....wwww.....",
  "...ffffff....",
  "...fkffkf..hh",
  "...fmmmmf..hh",
  "...ffppff..c.",
  "..rrrrrrrr.w.",
  ".wwwrrwwwwws.",
  "wwwwwbwwws...",
  "hcwwwwwwws...",
  ".wwwwbwwws...",
  ".wwwwwwwws...",
  ".wwwwbwwws...",
  "..wwwwwwws...",
  "...kk..kk....",
  "...kk..kk....",
  "..kkk..kkk...",
];
const LUIGI_PAL = { w: "#ffffff", s: "#e3ddea", f: "#f0c39a", h: "#f0c39a", k: "#3d3550", m: "#5a3a2e", p: "#c8554f", r: "#d24a4a", c: "#4a5a7a", b: "#59537a" };
const LUIGI = fromRows(LUIGI_ROWS, LUIGI_PAL, "luigi");

/* The TV's five channels, each 14 by 12 with two frames. All of it is original: an aquarium, a DJ at
   her decks, a football game, a card battle game and an arena battle game. */
const TV_W = 14, TV_H = 12;
const tvFrames = (a: string[], b: string[], pal: Record<string, string>, name: string) => [fromRows(a, pal, `tv ${name} a`), fromRows(b, pal, `tv ${name} b`)];
const AQUARIUM = { b: "#6fc3e6", B: "#a5dff2", c: "#4aa3d6", o: "#f3955e", y: "#f9df7e", w: "#eefbff", g: "#5fae7d", s: "#f0dca8" };
const CLUB = { p: "#3a2a5e", m: "#ff6ac1", c: "#5fd6e8", h: "#f58fb8", f: "#f6d0b1", k: "#f3f0ff", t: "#f9df7e", a: "#f6d0b1", g: "#8a8799", d: "#2b2540", w: "#f3f0ff", G: "#59537a" };
const FIELD = { g: "#6fbf73", w: "#f3f6fb", G: "#4f8f5a", r: "#e0525f", R: "#f7a396", u: "#5b8fd6", U: "#a9cdee", o: "#8a5a3a" };
const CARDS = { d: "#2c2f55", h: "#e0525f", e: "#9b7fd1", k: "#fff6d8", c: "#fbf3e6", r: "#e0525f", b: "#5b8fd6", g: "#6fbf73" };
/** A top-down arena: a lane and a river crossing a green map, a tower in each corner, one hero from each side. */
function arena(step: number): string[] {
  return Array.from({ length: TV_H }, (_, y) => Array.from({ length: TV_W }, (_, x) => {
    if ((x === 8 - step && y === 4 + step) || (x === 3 + step && y === 9 - step)) return x > 5 ? "r" : "u";
    if ((y === 2 + step && x >= 7 - step && x <= 9 - step) || (y === 7 - step && x >= 2 + step && x <= 4 + step)) return "h";
    if ((x >= 12 && y <= 1) || (x <= 1 && y >= 10)) return "T";
    if (x + y === 12 || x + y === 13) return "p";
    if (x - y === 1 || x - y === 2) return "w";
    return (x * 3 + y * 5) % 11 === 0 ? "G" : "g";
  }).join(""));
}
const ARENA = { g: "#6fbf73", G: "#5aa864", p: "#e3cfa0", w: "#6fc3e6", T: "#c9c2d6", r: "#e0525f", u: "#5b8fd6", h: "#a5e08a" };
const CHANNELS: Grid[][] = [
  tvFrames(
    ["bbbbbbbbbbbbbb", "bbbBbbbbbBbbbb", "bbooybbbbbbbbb", "bbbbbbbbbbbbbb", "cccccccyoocccc", "cccccccccccccc", "ccwccccccccccc", "cccooyccccccgc", "cgcccccccccggc", "cgccccccccccgc", "sgssssssssssgs", "ssssssssssssss"],
    ["bbbbbbbbbbbbbb", "bbbBbbbbbBbbbb", "bbbooybbbbbbbb", "bbbbbbbbbbbbbb", "ccccccyooccccc", "ccwccccccccccc", "cccccccccccccc", "ccccooycccccgc", "cgcccccccccggc", "cgccccccccccgc", "sgssssssssssgs", "ssssssssssssss"], AQUARIUM, "aquarium"),
  tvFrames(
    ["pmpppppppppcpp", "ppmpppppppcppp", "ppppphhhhppppp", "pppphkffkhpppp", "pppphhffhhpppp", "pppphtttthpppp", "pppahtttthappp", "ppggggggggggpp", "ppgdddggdddgpp", "ppgdwdggdwdgpp", "ppGGGGGGGGGGpp", "ppGGGGGGGGGGpp"],
    ["pcpppppppppmpp", "ppcpppppppmppp", "ppppphhhhppppp", "pppphkffkhpppp", "pppphhffhhpppp", "pppahtttthappp", "pppphtttthpppp", "ppggggggggggpp", "ppgdwdggdddgpp", "ppgdddggdwdgpp", "ppGGGGGGGGGGpp", "ppGGGGGGGGGGpp"], CLUB, "dj"),
  tvFrames(
    ["GGGGGGGGGGGGGG", "wwwwwwwwwwwwww", "gwggwggwggwggw", "gwggwggwggwggw", "gwgrwggwguwggw", "gwgRwgowgUwggw", "gwggwggwggwggw", "gwrgwggwggwugw", "gwRgwggwggwUgw", "gwggwggwggwggw", "wwwwwwwwwwwwww", "GGGGGGGGGGGGGG"],
    ["GGGGGGGGGGGGGG", "wwwwwwwwwwwwww", "gwggwggwggwggw", "gwggwggwggwggw", "gwgrwggwguwggw", "gwgRwggwoUwggw", "gwggwggwggwggw", "gwgrwggwgguwgw", "gwgRwggwggUwgw", "gwggwggwggwggw", "wwwwwwwwwwwwww", "GGGGGGGGGGGGGG"], FIELD, "football"),
  tvFrames(
    ["dddddddddddddd", "dhhhhddddeeddd", "ddddddddeeeedd", "ddddddddekkedd", "ddddddddeeeedd", "dddddddddeeddd", "dddddddddddddd", "dcccdcccdcccdd", "dcrcdcbcdcgcdd", "dcccdcccdcccdd", "dcccdcccdcccdd", "dddddddddddddd"],
    ["dddddddddddddd", "dhhhdddddeeddd", "ddddddddeeeedd", "ddddddddekkedd", "ddddddddeeeedd", "dddddddddeeddd", "dddddcccdddddd", "dcccdcbcdcccdd", "dcrcdcccdcgcdd", "dcccdcccdcccdd", "dcccdddddcccdd", "dddddddddddddd"], CARDS, "cards"),
  [fromRows(arena(0), ARENA, "tv arena a"), fromRows(arena(1), ARENA, "tv arena b")],
];

/** The bottom left cell of the TV's front, where it comes. */
const TV_AT: Pt = [Math.round(OX + (1.8 - 0.26) * HW), Math.round(OY + (1.8 + 0.26) * HH - 9)];

// A brown grey tabby with white: dark stripes over the head, a white blaze, muzzle, chest and paws, a pink nose.
const TABBY = fromRows(["o.....o..", "os...so..", "osososo..", "okowoko..", "owwpwwo..", ".owwwo..s", ".owwwo..o", ".owwwo.so", ".wwoowwo."],
  { o: "#8d7f73", s: "#5a504a", w: "#ffffff", k: "#2b2540", p: "#f58a9b" }, "tabby cat");
// A wiener dog: long, low, on short legs, with a long nose and a floppy ear. Standing, facing right.
const WIENER = fromRows([
  "...........bbb...",
  "..........dbbbbb.",
  "..........dbbkbbk",
  "b.........dbbbb..",
  ".bbbbbbbbbbbbb...",
  ".bbbbbbbbbbbbb...",
  ".bbbbbbbbbbbb....",
  "..bb.......bb....",
  "..dd.......dd....",
], { b: "#b9693a", d: "#8e4b28", k: "#2b2540" }, "wiener dog");
// A maltipoo: a small round cloud of cream curls with dark eyes and a button nose. Sitting, facing out.
const MALTIPOO = fromRows([
  "..cwccwc..",
  ".cwccccwc.",
  "dccccccccd",
  "dcckcckccd",
  "dccccccccd",
  ".ccckkccc.",
  "..cccccc..",
  ".cwccccwc.",
  ".cccccccc.",
  ".cdccccdc.",
  ".cc....cc.",
], { c: "#f3e3c7", w: "#fffaf0", d: "#e2c49a", k: "#2b2540" }, "maltipoo");

interface Ctx {
  g: Grid; pal: LadyPalette; look: Look; frame: number;
  /** What the TV is showing: 0 is off, 1 to 5 are the channels. */
  tv: number;
  /** Room coordinates (in floor tiles, z up) to the cell they land on. */
  P: (i: number, j: number, z?: number) => Pt;
  quad: (c: string, ...pts: Pt[]) => void;
  /** A line exactly one cell thick. */
  line: (c: string, a: Pt, b: Pt) => void;
  /** A box seen from the front: its left face (+j side), right face (+i side) and top. */
  box: (i0: number, i1: number, j0: number, j1: number, z0: number, z1: number, cols: string[]) => void;
  /** The color its owner gave this thing, or null for the one it came in. */
  tint: string | null;
  /** True while drawing something that is set down mirrored: its two side faces trade shades, so the light still comes from the left. */
  flip: boolean;
  /** What is already in the room behind a cell of this thing (the wall behind a wall lamp). */
  under: (x: number, y: number) => Cell;
  /** The shade a box's side is painted in, for the seams and stitches drawn on it: 0 is its +j side, 1 its +i side. */
  side: (cols: string[], face: 0 | 1) => string;
}
/** Three shades of one color for a box: its left face, its right face and its top. */
const faces = (c: string, right = 0.86, top = 0.3) => [c, mul(c, right), mix(c, "#ffffff", top)];
function ctx(pal: LadyPalette, look: Look, frame: number, tv = 0, how: { tint?: string | null; flip?: boolean; under?: Ctx["under"]; owners?: boolean; onto?: Grid } = {}): Ctx {
  const g = how.onto ?? blank(ROOM_W, ROOM_H, null, !!how.owners), flip = !!how.flip;
  const P = (i: number, j: number, z = 0): Pt => [OX + (i - j) * HW, OY + (i + j) * HH - z];
  const quad = (c: string, ...pts: Pt[]) => fillPoly(g, pts, c);
  const line = (c: string, a: Pt, b: Pt) => {
    let x = Math.round(a[0]), y = Math.round(a[1]);
    const x1 = Math.round(b[0]), y1 = Math.round(b[1]), dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y), sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
    for (let err = dx + dy; ;) {
      put(g, x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  };
  const box: Ctx["box"] = (i0, i1, j0, j1, z0, z1, [left, right, top]) => {
    quad(flip ? right : left, P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1), P(i0, j1, z1));
    quad(flip ? left : right, P(i1, j0, z0), P(i1, j1, z0), P(i1, j1, z1), P(i1, j0, z1));
    quad(top, P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1));
  };
  return { g, P, quad, line, box, pal, look, frame, tv, tint: how.tint ?? null, flip, under: how.under ?? ((x, y) => g.cells[y]?.[x] ?? null), side: (cols, face) => cols[flip ? 1 - face : face] };
}

/** Both walls, `n` tiles long and `h` tall, in the house's own color or the wall that is in use. */
function drawWalls({ g, P, quad, line, pal }: Ctx, wall: Furniture | null, n = N, h = WALL) {
  const base = wall === "wall_cream" ? "#fbf1dc" : wall === "wall_sky" ? "#cfe3f5" : wall === "wall_rose" ? "#f6d9df" : mix(pal.body, "#ffffff", 0.45);
  const left = base, right = mul(base, 0.93);
  quad(left, P(0, 0), P(0, n), P(0, n, h), P(0, 0, h));
  quad(right, P(0, 0), P(n, 0), P(n, 0, h), P(0, 0, h));
  if (wall === "wall_stripes") for (let a = 0.06; a + 0.125 <= n; a += 0.25) {
    quad(mix(left, "#ffffff", 0.5), P(0, a), P(0, a + 0.125), P(0, a + 0.125, h), P(0, a, h));
    quad(mix(right, "#ffffff", 0.5), P(a, 0), P(a + 0.125, 0), P(a + 0.125, 0, h), P(a, 0, h));
  }
  if (wall === "wall_dots") for (let row = 0, z = 9; z < h - 2; row++, z += 7) for (let a = row % 2 ? 0.25 : 0.125; a < n - 0.05; a += 0.25) {
    const [lx, ly] = P(0, a, z), [rx, ry] = P(a, 0, z);
    put(g, lx, ly, mix(left, "#ffffff", 0.7)); put(g, rx, ry, mix(right, "#ffffff", 0.7));
  }
  // the corner where the walls meet, and a baseboard with a shadow line above it
  line(mul(right, 0.9), P(0, 0), P(0, 0, h));
  quad(pal.trim, P(0, 0), P(0, n), P(0, n, 3), P(0, 0, 3));
  quad(mul(pal.trim, 0.93), P(0, 0), P(n, 0), P(n, 0, 3), P(0, 0, 3));
  line(mul(left, 0.84), P(0, 0, 3), P(0, n, 3));
  line(mul(right, 0.84), P(0, 0, 3), P(n, 0, 3));
}

/** The two tall windows in the left wall: glass, a frame and one bar across the middle (each one cell thick),
    a sill below and a cap above. By day the glass catches the light; at night it is dark, with stars. */
function drawWindows({ g, P, quad, line }: Ctx, night: boolean) {
  const mid = (SILL + HEAD) / 2;
  WINDOWS.forEach(([j0, j1], k) => {
    quad(night ? GLASS.night : GLASS.day, P(0, j0, SILL), P(0, j1, SILL), P(0, j1, HEAD), P(0, j0, HEAD));
    const w = j1 - j0;
    // stars and glints sit a set way up each pane, so they keep their places however tall the window is
    const up = (t: number) => SILL + t * (HEAD - SILL);
    if (night) for (const [a, t] of k ? [[0.22, 0.8], [0.7, 0.62], [0.4, 0.3], [0.78, 0.15]] : [[0.3, 0.85], [0.74, 0.7], [0.2, 0.38], [0.62, 0.2]]) { const [x, y] = P(0, j0 + a * w, up(t)); put(g, x, y, GLASS.star); }
    else for (const [a, t] of [[0.2, 0.88], [0.56, 0.33]]) line(GLASS.glint, P(0, j0 + a * w, up(t)), P(0, j0 + a * w + 0.14, up(t) - 4));
    for (const [a, b] of [[P(0, j0, SILL), P(0, j1, SILL)], [P(0, j0, HEAD), P(0, j1, HEAD)], [P(0, j0, SILL), P(0, j0, HEAD)], [P(0, j1, SILL), P(0, j1, HEAD)], [P(0, j0, mid), P(0, j1, mid)]]) line(FRAME, a, b);
    quad(FRAME, P(0, j0 - 0.06, SILL - 2), P(0, j1 + 0.06, SILL - 2), P(0, j1 + 0.06, SILL), P(0, j0 - 0.06, SILL));
    quad(FRAME, P(0, j0 - 0.06, HEAD), P(0, j1 + 0.06, HEAD), P(0, j1 + 0.06, HEAD + 2), P(0, j0 - 0.06, HEAD + 2));
  });
}

/** The floor, `n` tiles across: wooden planks unless another floor is in use. */
function drawFloor({ g, P, quad, line, pal }: Ctx, floor: Furniture | null, n = N) {
  let edge = ["#c19a72", "#a07c5c"];
  if (floor === "floor_tile") {
    const s = N / 8, count = Math.ceil(n / s);
    for (let a = 0; a < count; a++) for (let b = 0; b < count; b++)
      quad((a + b) % 2 ? "#c9d9ea" : "#f6f0e2", P(a * s, b * s), P(Math.min(n, (a + 1) * s), b * s), P(Math.min(n, (a + 1) * s), Math.min(n, (b + 1) * s)), P(a * s, Math.min(n, (b + 1) * s)));
    edge = ["#d8cfc0", "#bfb4a2"];
  } else if (floor === "floor_carpet") {
    const base = mix(pal.accent, "#ffffff", 0.55);
    quad(base, P(0, 0), P(n, 0), P(n, n), P(0, n));
    // a soft pile: scattered darker and lighter flecks
    const rnd = (k: number) => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };
    for (let k = 0; k < n * n * 30; k++) { const [x, y] = P(rnd(k) * n, rnd(k + 0.5) * n); put(g, x, y, k % 3 ? mul(base, 0.93) : mix(base, "#ffffff", 0.35)); }
    quad(base, P(n - 0.04, 0), P(n, 0), P(n, n), P(n - 0.04, n));
    edge = [mul(base, 0.82), mul(base, 0.7)];
  } else {
    const [a, b, seam] = floor === "floor_dark" ? ["#a2714e", "#94643f", "#7b5133"] : ["#e6bd8a", "#dcb07c", "#c99a68"];
    for (let k = 0; k < n * 4; k++) {
      const i0 = k / 4, i1 = Math.min(n, (k + 1) / 4);
      quad(k % 2 ? b : a, P(i0, 0), P(i1, 0), P(i1, n), P(i0, n));
      // where two boards meet end to end, staggered from plank to plank
      for (let j = 0.35 + ((k * 7) % 10) / 10; j < n - 0.1; j += 1.3) line(seam, P(i0 + 0.02, j), P(i1 - 0.04, j));
    }
    if (floor === "floor_dark") edge = ["#7b5133", "#684229"];
  }
  quad(edge[0], P(0, n), P(n, n), P(n, n, -6), P(0, n, -6));
  quad(edge[1], P(n, 0), P(n, n), P(n, n, -6), P(n, 0, -6));
}

const DRAW: Partial<Record<Furniture, (c: Ctx) => void>> = {
  picture: ({ g, P, quad, line, tint }) => {
    const [j0, j1] = PICTURE;
    quad("#fff1f3", P(0, j0, 23), P(0, j1, 23), P(0, j1, 35), P(0, j0, 35));
    for (const [a, b] of [[P(0, j0, 23), P(0, j1, 23)], [P(0, j0, 35), P(0, j1, 35)], [P(0, j0, 23), P(0, j0, 35)], [P(0, j1, 23), P(0, j1, 35)]]) line(tint ?? WOOD[1], a, b);
    const [x, y] = P(0, (j0 + j1) / 2, 29); stamp(g, HEART, Math.round(x) - 2, Math.round(y) - 2);
  },
  shelf: ({ P, line, box, tint }) => {
    // two brackets, the board, four books with a band on each spine, and a gold cup
    const W = tint ? faces(tint, 0.84, 0.25) : WOOD;
    for (const i of [0.5, 1.27]) { line(W[1], P(i, 0, 22), P(i, 0, 26)); line(W[1], P(i, 0, 22), P(i, 0.12, 26)); }
    box(0.35, 1.4, 0, 0.14, 26, 28, W);
    ([["#e8806f", 0.42, 9], ["#7fb0e0", 0.52, 8], ["#f2d98c", 0.62, 9], ["#9cc5a8", 0.72, 7]] as [string, number, number][]).forEach(([c, i, h]) => {
      box(i, i + 0.09, 0.02, 0.12, 28, 28 + h, [c, mul(c, 0.85), mix(c, "#ffffff", 0.3)]);
      line(mix(c, "#ffffff", 0.55), P(i, 0.12, 28 + h - 2), P(i + 0.09, 0.12, 28 + h - 2));
    });
    box(1.08, 1.24, 0.03, 0.11, 28, 33, ["#f6c25b", "#d9a43c", "#fff1b8"]);
  },
  rug: ({ g, P, quad, line, pal, tint }) => {
    const main = tint ?? pal.accent, light = mix(main, "#ffffff", 0.45), [i0, i1, j0, j1] = RUG;
    quad(main, P(i0, j0), P(i1, j0), P(i1, j1), P(i0, j1));
    // a thin border, a lighter field, and a small diamond in the middle
    for (const [a, b] of [[P(i0 + 0.1, j0 + 0.1), P(i1 - 0.1, j0 + 0.1)], [P(i0 + 0.1, j1 - 0.1), P(i1 - 0.1, j1 - 0.1)], [P(i0 + 0.1, j0 + 0.1), P(i0 + 0.1, j1 - 0.1)], [P(i1 - 0.1, j0 + 0.1), P(i1 - 0.1, j1 - 0.1)]]) line(light, a, b);
    quad(light, P(i0 + 0.25, j0 + 0.25), P(i1 - 0.25, j0 + 0.25), P(i1 - 0.25, j1 - 0.25), P(i0 + 0.25, j1 - 0.25));
    const mi = (i0 + i1) / 2, mj = (j0 + j1) / 2;
    quad(main, P(mi - 0.2, mj - 0.16), P(mi + 0.2, mj - 0.16), P(mi + 0.2, mj + 0.16), P(mi - 0.2, mj + 0.16));
    // fringe along the two short ends
    for (let j = j0 + 0.04; j < j1; j += 0.085) { const [x, y] = P(i0 - 0.02, j); put(g, x, y, light); const [x2, y2] = P(i1 + 0.02, j); put(g, x2, y2, light); }
  },
  // Headboard, frame, mattress, a blanket in the color of their top with its edge turned down, and the pillow.
  bed: ({ P, quad, line, box, look, tint, side }) => {
    const cover = tint ?? look.top;
    box(0.06, 0.8, 0.2, 0.27, 0, 17, WOOD);
    line(mix(WOOD[2], "#ffffff", 0.3), P(0.06, 0.27, 17), P(0.8, 0.27, 17));
    box(0.06, 0.8, 0.27, 1.75, 0, 5, WOOD);
    line(mul(side(WOOD, 0), 0.85), P(0.06, 1.75, 2), P(0.8, 1.75, 2));
    box(0.06, 0.8, 0.27, 1.75, 5, 9, ["#f3ecdc", "#dcd3c0", "#fffaf0"]);
    box(0.06, 0.8, 0.8, 1.75, 5, 10, [mul(cover, 0.9), mul(cover, 0.8), cover]);
    quad(mix(cover, "#ffffff", 0.55), P(0.06, 0.8, 10), P(0.8, 0.8, 10), P(0.8, 0.93, 10), P(0.06, 0.93, 10));
    quad(mul(cover, 0.88), P(0.06, 1.5, 10), P(0.8, 1.5, 10), P(0.8, 1.57, 10), P(0.06, 1.57, 10));
    box(0.16, 0.7, 0.32, 0.64, 9, 12, ["#e9e3f2", "#d2cbe0", "#ffffff"]);
  },
  // A cabinet with two doors, and the tank on top: gravel, a water plant, one fish and its bubbles.
  tank: ({ g, P, quad, line, box, frame, tint, side }) => {
    const T = tint ? faces(tint, 0.84) : TABLE;
    box(0.95, 1.6, 0.06, 0.42, 0, 9, T);
    line(mul(side(T, 0), 0.82), P(1.275, 0.42, 1), P(1.275, 0.42, 8));
    for (const i of [1.2, 1.35]) { const [x, y] = P(i, 0.42, 5); put(g, x, y, "#f6c25b"); }
    box(1.0, 1.55, 0.1, 0.38, 9, 18, ["#9fd7e8", "#84c3d8", "#c9eef6"]);
    quad("#e9dfcf", P(1.0, 0.38, 9), P(1.55, 0.38, 9), P(1.55, 0.38, 10.6), P(1.0, 0.38, 10.6));
    line("#6aa5bb", P(1.0, 0.38, 18), P(1.55, 0.38, 18));
    for (let z = 11; z < 15; z++) { const [x, y] = P(1.47, 0.38, z); put(g, x + (z % 2), y, "#6fae62"); }
    const swim = [0, 0.07, 0.14, 0.21, 0.14, 0.07][Math.floor(frame / 3) % 6], [x, y] = P(1.1 + swim, 0.38, 14);
    put(g, x, y, "#f3955e"); put(g, x + 1, y, "#f3955e"); put(g, x - 1, y - 1, "#f9cf7e");
    const [bx, by] = P(1.36, 0.38, 13 + (frame % 4)); put(g, bx, by, "#eefbff");
  },
  // A bedside table on short legs with two drawers and their knobs, and a lamp on top.
  lamp: c => {
    const { g, P, line, box } = c;
    bedsideTable(c);
    for (const i of [0.24, 0.3, 0.36]) { const [x, y] = P(i, 2.1, 11); put(g, x, y, "#8a7aa6"); }
    for (let z = 12; z < 16; z++) { const [x, y] = P(0.3, 2.1, z); put(g, x, y, "#8a7aa6"); }
    box(0.2, 0.4, 2.0, 2.2, 16, 21, ["#ffe9a3", "#ffd98a", "#fff3c4"]);
    line("#fff8dc", P(0.2, 2.2, 20), P(0.4, 2.2, 20));
  },
  // The same table with a frosted glass ball on a small foot: lit from inside, brightest at the top left.
  lamp_globe: c => {
    const { g, P } = c;
    bedsideTable(c);
    const [cx, cy] = P(0.3, 2.1, 17).map(Math.round);
    for (const dx of [-1, 0, 1]) put(g, cx + dx, cy + 5, "#d8d2e6");
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > 20.25) continue;
      put(g, cx + dx, cy + dy, (dx + 1.5) ** 2 + (dy + 1.5) ** 2 <= 2.3 ? "#ffffff" : dx + dy >= 4 ? "#efe3c6" : "#fffbe6");
    }
  },
  // A thick ring of orange glass on the wall over the bed. It is built outward from the wall in thin
  // slices of a round tube, darkest against the wall and brightest along the ridge facing the room,
  // so it reads as a fat glass donut and not a flat disc. The wall glows a little around it.
  lamp_donut: ({ g, tint, under }) => {
    const j0 = 0.44, z0 = 31, R = 4.4, r = 2.2, T = 2 * r;
    // from the wall out to the ridge, then the dark and the bright side of the hole, the glow and the glint
    const glass = tint ? [mul(tint, 0.82), tint, mix(tint, "#ffffff", 0.3), mix(tint, "#ffffff", 0.58), mul(tint, 0.68), mix(tint, "#ffffff", 0.72), mix(tint, "#ffffff", 0.5), mix(tint, "#ffffff", 0.9)]
      : ["#d9622f", "#f58a45", "#ffac62", "#ffd28f", "#b54e28", "#ffe2ad", "#ffcf8a", "#fff3df"];
    const cx = Math.round(OX - j0 * HW), cy = Math.round(OY + j0 * HH - z0), span = Math.ceil(R + r + T + 4);
    /** How far this cell is from the ring's middle, measured on the wall, for the slice `s` cells out from it. */
    const from = (x: number, y: number, s: number) => { const j = (OX - (x + 0.5 - s)) / HW, z = OY + j * HH - (y + 0.5 - s / 2); return [Math.hypot((j - j0) * HW, z - z0), j, z]; };
    const each = (f: (x: number, y: number) => void) => { for (let y = cy - span; y <= cy + span; y++) for (let x = cx - span; x <= cx + span; x++) if (x >= 0 && y >= 0 && x < ROOM_W && y < ROOM_H) f(x, y); };
    each((x, y) => { const [d, j] = from(x, y, 0), was = under(x, y); if (was && j >= 0 && j < 0.8 && d <= R + r + 2.4) put(g, x, y, mix(was, glass[6], 0.3)); });
    for (let s = 0; s <= T; s += 0.5) {
      const w = Math.sqrt(Math.max(0, r * r - (s - r) * (s - r))), t = s / T;
      const color = glass[t < 0.3 ? 0 : t < 0.62 ? 1 : t < 0.9 ? 2 : 3];
      each((x, y) => { if (Math.abs(from(x, y, s)[0] - R) <= w) put(g, x, y, color); });
    }
    // The hole, seen at the tube's widest: the far side of it is in shadow, the near side catches the light.
    each((x, y) => { const [d, j, z] = from(x, y, r); if (d < R - r + 0.35) put(g, x, y, (j - j0) * HW + (z - z0) > 0.4 ? glass[4] : glass[5]); });
    // one bright glint on the ridge, toward the upper left
    put(g, cx + T - 0.45 * R, cy + T / 2 - 0.8 * R, glass[7]);
  },
  // Flat woven checks in cream and olive, with an orange line along one side and a lilac line along the other.
  rug_check: c => checkRug(c),
  // A low console with two doors against the bare stretch of the right wall, and a flat TV standing on it.
  // The screen faces into the room, so its picture leans with the wall: one cell down for every two across.
  tv: ({ g, P, line, box, frame, tv, tint, flip, side }) => {
    const T = tint ? faces(tint, 0.84) : TABLE;
    box(1.72, 2.56, 0.06, 0.4, 0, 8, T);
    line(mul(side(T, 0), 0.82), P(2.14, 0.4, 1), P(2.14, 0.4, 7));
    for (const i of [2.07, 2.21]) { const [x, y] = P(i, 0.4, 4); put(g, x, y, "#f6c25b"); }
    const [bx, by] = TV_AT, on = tv >= 1 && tv <= CHANNELS.length ? CHANNELS[tv - 1][Math.floor(frame / 3) % 2] : null;
    for (const u of [6, 7, 8, 9]) put(g, bx + u, by + 1 + Math.floor(u / 2), "#3d3550");   // its foot
    for (let u = 0; u < TV_W + 2; u++) {
      const top = by - (TV_H + 2) + Math.floor(u / 2);
      for (let v = 0; v < TV_H + 3; v++) {
        const inside = u >= 1 && u <= TV_W && v >= 1 && v <= TV_H;
        // the frame, a little lighter along the top where it catches the light
        put(g, bx + u, top + v, !inside ? (v === 0 ? "#59537a" : "#3d3550") : on ? on.cells[v - 1][flip ? TV_W - u : u - 1]! : (u + v === 7 || u + v === 8) && v < 6 ? "#6a6488" : "#4a4563");
      }
    }
  },
  // Three sofas share one spot, against the left wall past the bedside table, facing into the room.
  // Chunky and boxy, in olive corduroy: it sits straight on the floor, and the wales run down its front.
  sofa_cord: ({ P, line, box, tint, side }) => {
    const O = tint ? faces(tint, 0.84, 0.18) : ["#98a25e", "#7f8a4b", "#aab36f"], wale = mul(side(O, 1), 0.9);
    box(0.06, 0.26, 2.35, 3.35, 0, 16, O);
    box(0.26, 0.7, 2.35, 2.5, 0, 12, O);
    box(0.26, 0.72, 2.5, 3.2, 0, 8, O);
    for (let j = 2.56; j < 3.2; j += 0.085) { line(wale, P(0.72, j, 1), P(0.72, j, 7)); line(wale, P(0.26, j, 9), P(0.26, j, 15)); }
    line(mul(O[2], 0.88), P(0.26, 2.85, 8), P(0.72, 2.85, 8));
    box(0.26, 0.7, 3.2, 3.35, 0, 12, O);
    for (let j = 3.22; j < 3.35; j += 0.085) line(wale, P(0.7, j, 1), P(0.7, j, 11));
  },
  // Low and deep, in beige: a thin seat on slim legs, two seat cushions and two loose back cushions, open at both ends.
  sofa_low: ({ P, line, box, tint }) => {
    const B = tint ? faces(tint, 0.9, 0.4) : ["#e9dcc6", "#d3c3a8", "#f3e9d8"];
    for (const [i, j] of [[0.72, 2.42], [0.72, 3.28], [0.1, 3.28]]) line("#59537a", P(i, j, 0), P(i, j, 3));
    box(0.06, 0.74, 2.38, 3.32, 3, 6, [mul(B[0], 0.92), mul(B[1], 0.92), B[0]]);
    box(0.08, 0.26, 2.42, 2.83, 6, 15, B);
    box(0.08, 0.26, 2.87, 3.28, 6, 15, B);
    box(0.26, 0.74, 2.4, 2.84, 6, 9, B);
    box(0.26, 0.74, 2.86, 3.3, 6, 9, B);
  },
  // Soft and round, in off-white boucle: the back sweeps down into low arms, with a nubbly texture.
  sofa_curvy: ({ g, P, box, tint }) => {
    const C = tint ? faces(tint, 0.9, 0.45) : ["#f4eee2", "#ddd5c5", "#fbf7ee"];
    for (const [i, j] of [[0.66, 2.44], [0.66, 3.26], [0.12, 3.3]]) { const [x, y] = P(i, j, 0); put(g, x, y, "#8a7aa6"); }
    box(0.06, 0.26, 2.36, 2.42, 1, 11, C); box(0.06, 0.26, 2.42, 3.28, 1, 14, C); box(0.06, 0.26, 3.28, 3.34, 1, 11, C);
    box(0.26, 0.56, 2.36, 2.48, 1, 11, C); box(0.56, 0.66, 2.38, 2.48, 1, 9, C);
    box(0.26, 0.7, 2.48, 3.22, 1, 8, C); box(0.7, 0.74, 2.52, 3.18, 1, 7, C);
    box(0.26, 0.56, 3.22, 3.34, 1, 11, C); box(0.56, 0.66, 3.22, 3.32, 1, 9, C);
    // the nubbly weave: a scatter of slightly darker stitches over the whole sofa
    const rnd = (k: number) => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };
    for (let k = 0; k < 55; k++) {
      const [x, y] = P(0.06 + rnd(k) * 0.66, 2.36 + rnd(k + 0.3) * 0.98, 1 + rnd(k + 0.7) * 13).map(Math.round), was = g.cells[y]?.[x];
      if (was && C.includes(was)) put(g, x, y, mul(was, 0.94));
    }
  },
  // A tall floor lamp at the near end of the sofa: a round foot and one stem that splits, like a tuning
  // fork, into three slim rods. Each holds a glass ball: the right one tallest, the left next, the middle lowest.
  lamp_floor: ({ g, P, line, tint }) => {
    const [x, y] = P(0.8, 3.45).map(Math.round), [metal, foot, footTop] = tint ? [tint, mul(tint, 0.78), mul(tint, 0.9)] : ["#b8b2c6", "#8a8799", "#a39fb3"];
    const ball = (bx: number, by: number) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        if (dx * dx + dy * dy <= 5) put(g, bx + dx, by + dy, dx + dy >= 2 ? "#efe3c6" : dx + dy <= -2 ? "#ffffff" : "#fffbe6");
    };
    for (let dx = -3; dx <= 3; dx++) put(g, x + dx, y, foot);
    for (let dx = -2; dx <= 2; dx++) put(g, x + dx, y - 1, footTop);
    line(metal, [x, y - 2], [x, y - 16]);                                   // the stem, carrying on up as the middle rod
    line(metal, [x - 3, y - 7], [x + 3, y - 7]);                             // the fork, with rounded corners
    line(metal, [x - 4, y - 8], [x - 4, y - 22]);                            // left rod
    line(metal, [x + 4, y - 8], [x + 4, y - 28]);                            // right rod, the tallest
    ball(x, y - 19); ball(x - 4, y - 25); ball(x + 4, y - 31);
  },
  luigi: ({ g, P, tint }) => {
    const [x, y] = P(STAND[0] + 0.82, STAND[1] - 0.57), statue = tint ? fromRows(LUIGI_ROWS, { ...LUIGI_PAL, r: tint }, "luigi") : LUIGI;
    stamp(g, statue, Math.round(x) - 6, Math.round(y) + 1 - statue.h);
  },
  plant: ({ g, P, box, tint }) => {
    const pot = tint ? faces(tint, 0.88, 0.25) : ["#d98a66", "#bf7352", "#eaa583"];
    box(3.27, 3.45, 0.1, 0.28, 0, 5, pot);
    box(3.25, 3.47, 0.08, 0.3, 5, 6, [pot[2], pot[0], "#8a5a3a"]);
    const [x, y] = P(3.36, 0.19, 6); stamp(g, SHRUB, Math.round(x) - 6, Math.round(y) - 6);
  },
};

function bedsideTable({ g, P, line, box, tint, side }: Ctx) {
  const T = tint ? faces(tint, 0.84) : TABLE;
  box(0.1, 0.5, 1.9, 2.3, 1, 10, T);
  for (const [i, j] of [[0.12, 2.28], [0.48, 2.28], [0.48, 1.92]]) { const [x, y] = P(i, j, 0); put(g, x, y, mul(T[1], 0.8)); }
  box(0.08, 0.52, 1.88, 2.32, 10, 11, [T[2], T[0], mix(T[2], "#ffffff", 0.25)]);
  line(mul(side(T, 1), 0.78), P(0.5, 1.9, 5.5), P(0.5, 2.3, 5.5));
  for (const z of [3, 8]) { const [x, y] = P(0.5, 2.1, z); put(g, x, y, "#f6c25b"); }
}

function checkRug({ P, quad, tint }: Ctx) {
  // Quarter-tile checks land on whole cells, so every square comes out the same shape.
  const [i0, i1, j0, j1] = RUG, e = 0.085, s = 0.25;
  quad("#f3955e", P(i0, j0 - e), P(i1, j0 - e), P(i1, j0), P(i0, j0));
  quad("#c5aef0", P(i0, j1), P(i1, j1), P(i1, j1 + e), P(i0, j1 + e));
  for (let a = 0; i0 + a * s < i1; a++) for (let b = 0; j0 + b * s < j1; b++)
    quad((a + b) % 2 ? "#f6efdc" : tint ?? "#939d5c", P(i0 + a * s, j0 + b * s), P(i0 + (a + 1) * s, j0 + b * s), P(i0 + (a + 1) * s, j0 + (b + 1) * s), P(i0 + a * s, j0 + (b + 1) * s));
}

/** Where each pet sits. The black cat is on the bed and the maltipoo on the sofa, however high those are
    (or on the floor in those spots); the grey cat is on the window sill. */
function drawPet({ g, P, frame }: Ctx, id: Furniture, bedTop: number, sofaTop: number) {
  const hop = (n: number) => ((frame + n * 5) % 16 < 1 ? -1 : 0);
  const sit = (sprite: Grid, p: Pt, n: number) => stamp(g, sprite, Math.round(p[0]) - Math.floor(sprite.w / 2), Math.round(p[1]) + 1 - sprite.h + hop(n));
  const [pi, pj] = STAND;
  if (id === "cat") sit(CATS.cat, P(pi - 0.4, pj + 0.45), 0);
  if (id === "cat_black") sit(CATS.cat_black, P(0.43, 1.3, bedTop), 1);
  if (id === "cat_grey") sit(CATS.cat_grey, P(0, (WINDOWS[0][0] + WINDOWS[0][1]) / 2, SILL), 2);
  if (id === "cat_siamese") sit(SIAMESE, P(pi - 0.25, pj - 0.8), 6);
  if (id === "cat_tabby") sit(TABBY, P(1.3, 0.72), 9);
  if (id === "dog_golden") sit(petDog(0), P(pi + 0.7, pj + 0.7, -1), 3);
  if (id === "dog_shepherd") sit(petDog(1, true), P(pi + 0.8, pj + 0.03, -1), 4);
  if (id === "dog_brown") sit(petDog(2, true), P(3.2, 0.5, -1), 5);
  if (id === "dog_wiener") sit(WIENER, P(1.3, 3.0, -1), 7);
  if (id === "dog_maltipoo") sit(MALTIPOO, P(0.47, 2.55, sofaTop), 8);
}

/** A patch of floor, as [i0, i1, j0, j1] in floor tiles. */
export type Rect = [number, number, number, number];
/** How many floor tiles the room is each way, and how many cells one tile is across and down. */
export const TILES = N, TILE_W = HW, TILE_H = HH;
const around = (i: number, j: number, r = 0.15): Rect => [i - r, i + r, j - r, j + r];
const SOFA_SPOT: Rect = [0.06, 0.74, 2.35, 3.35], TABLE_SPOT: Rect = [0.08, 0.52, 1.88, 2.32];
/** Where each thing is until its owner moves it: the patch of floor it covers, as [i0, i1, j0, j1] in floor tiles.
    Things that hang on a wall have no depth. The mattress every home starts with moves as the bed. */
const SPOT: Partial<Record<Furniture, Rect>> = {
  picture: [0, 0, PICTURE[0], PICTURE[1]], shelf: [0.35, 1.4, 0, 0.14], lamp_donut: [0, 0.2, 0.16, 0.72],
  rug: [RUG[0], RUG[1], RUG[2], RUG[3]], rug_check: [RUG[0], RUG[1], RUG[2] - 0.085, RUG[3] + 0.085],
  bed: [0.06, 0.8, 0.2, 1.75], tank: [0.95, 1.6, 0.06, 0.42], tv: [1.72, 2.56, 0.06, 0.4],
  lamp: TABLE_SPOT, lamp_globe: TABLE_SPOT, sofa_curvy: SOFA_SPOT, sofa_low: SOFA_SPOT, sofa_cord: SOFA_SPOT,
  lamp_floor: [0.72, 0.9, 3.36, 3.5], luigi: around(STAND[0] + 0.82, STAND[1] - 0.57, 0.2), plant: [3.25, 3.47, 0.08, 0.3],
  cat: around(STAND[0] - 0.4, STAND[1] + 0.45), cat_siamese: around(STAND[0] - 0.25, STAND[1] - 0.8), cat_tabby: around(1.3, 0.72),
  dog_golden: around(STAND[0] + 0.7, STAND[1] + 0.7), dog_shepherd: around(STAND[0] + 0.8, STAND[1] + 0.03), dog_brown: around(3.2, 0.5),
  dog_wiener: around(1.3, 3.0), dog_maltipoo: around(0.47, 2.55),
};
/** How high on its wall a hanging thing is, for the mark that shows it is picked up. */
const HANGS: Partial<Record<Furniture, [number, number]>> = { picture: [23, 35], shelf: [22, 37], lamp_donut: [22, 40] };
/** Whether a thing hangs on a wall, and whether it has a place in the room at all (walls and floors do not). */
export const hangs = (id: Furniture): boolean => !!HANGS[id];
export const hasSpot = (id: Furniture): boolean => !!SPOT[id];
/** The stretches of each wall where nothing can hang: the two windows with their sills and caps in the left
    wall (measured along j), and the door with its light switch in the right wall (measured along i). */
export const WALL_TAKEN: { left: [number, number][]; right: [number, number][] } = {
  left: WINDOWS.map(([j0, j1]) => [j0 - 0.06, j1 + 0.06]), right: [[DOOR[0] - 0.2, DOOR[1] + 0.04]],
};
/** Where the resident stands. Nothing can be set down on them. */
export const RESIDENT: Rect = around(STAND[0], STAND[1], 0.18);
/** The color a piece of furniture comes in: the part that changes when its owner recolors it. */
export function cameIn(id: Furniture, look: Look, slot: number): string {
  const fixed: Partial<Record<Furniture, string>> = {
    picture: WOOD[1], shelf: WOOD[0], tank: TABLE[0], lamp: TABLE[0], lamp_globe: TABLE[0], tv: TABLE[0], lamp_donut: "#f58a45", rug_check: "#939d5c",
    sofa_cord: "#98a25e", sofa_low: "#e9dcc6", sofa_curvy: "#f4eee2", lamp_floor: "#b8b2c6", luigi: LUIGI_PAL.r, plant: "#d98a66",
  };
  return fixed[id] ?? (id === "bed" ? look.top : LADIES[slot % LADIES.length].accent);
}

/** Where a thing ends up: the floor it covers, how many whole cells its drawing moves, and whether it is mirrored.
    A turned thing with no place of its own sits at the mirror image of where it came. */
export function placed(id: Furniture, p: Placement | undefined): { rect: Rect; dx: number; dy: number; flip: boolean } {
  const [i0, i1, j0, j1] = SPOT[id]!, flip = !!p?.turn;
  const [bi, bj, wi, wj] = flip ? [j0, i0, j1 - j0, i1 - i0] : [i0, j0, i1 - i0, j1 - j0];
  const [ai, aj] = p?.at ?? [bi, bj];
  return { rect: [ai, ai + wi, aj, aj + wj], dx: Math.round(((ai - bi) - (aj - bj)) * HW), dy: Math.round(((ai - bi) + (aj - bj)) * HH), flip };
}

/** One spare sheet that every thing is drawn on by itself before it is set down. It is wiped as it is read,
    so a room with twenty things does not make twenty sheets every frame. */
let spare: Grid | null = null;
/** Draw one thing by itself, then set it down in the room: moved by whole cells, and mirrored when it is turned.
    `wash` recolors every cell of it toward one color (a thing that does not fit where it is held turns red).
    Returns the cells it covers as [left, right, top], or null when it drew nothing. */
function setDown(room: Ctx, id: Furniture, p: Placement | undefined, draw: (c: Ctx) => void, wash: string | null = null): [number, number, number] | null {
  const { dx, dy, flip } = placed(id, p), to = (x: number) => (flip ? ROOM_W - 1 - x : x) + dx;
  const c = ctx(room.pal, room.look, room.frame, room.tv, { tint: p?.color ?? null, flip, under: (x, y) => room.g.cells[y + dy]?.[to(x)] ?? null, onto: spare ??= blank(ROOM_W, ROOM_H) });
  draw(c);
  let left = ROOM_W, right = -1, top = ROOM_H;
  for (let y = 0; y < ROOM_H; y++) {
    const row = c.g.cells[y];
    for (let x = 0; x < ROOM_W; x++) {
      const cell = row[x];
      if (!cell) continue;
      row[x] = null;
      put(room.g, to(x), y + dy, wash ? mix(cell, wash, 0.45) : cell, id);
      left = Math.min(left, to(x)); right = Math.max(right, to(x)); top = Math.min(top, y + dy);
    }
  }
  return right < 0 ? null : [left, right, top];
}

/** The mattress every home starts with: piped edges, and a pillow. */
function mattress({ P, line, box, side }: Ctx) {
  box(0.1, 0.78, 0.3, 1.72, 0, 4, ["#f3ecdc", "#dcd3c0", "#fffaf0"]);
  const piping = ["#d9cfbb", "#c6bca9"];
  line(side(piping, 0), P(0.1, 1.72, 2), P(0.78, 1.72, 2)); line(side(piping, 1), P(0.78, 0.3, 2), P(0.78, 1.72, 2));
  box(0.18, 0.68, 0.34, 0.64, 4, 7, ["#e9e3f2", "#d2cbe0", "#ffffff"]);
}

/** Back to front. One thing goes before another when it is wholly farther back along either wall; things that
    cannot hide each other keep the order they came in. */
function backToFront<T extends { rect: Rect }>(things: T[]): T[] {
  const before = (a: Rect, b: Rect) => {
    const ab = a[1] <= b[0] + 1e-6 || a[3] <= b[2] + 1e-6, ba = b[1] <= a[0] + 1e-6 || b[3] <= a[2] + 1e-6;
    return ab !== ba ? ab : !ab && a[0] + a[1] + a[2] + a[3] < b[0] + b[1] + b[2] + b[3];
  };
  const left = [...things], out: T[] = [];
  while (left.length) {
    const k = Math.max(0, left.findIndex(t => !left.some(o => o !== t && before(o.rect, t.rect))));
    out.push(...left.splice(k, 1));
  }
  return out;
}

/** A small arrow that bobs over the thing that is picked up. */
const PICK_ARROW = fromRows(["aaaaaaa", ".aaaaa.", "..aaa..", "...a..."], { a: "#f0626e" }, "pick arrow");

export interface RoomOpts {
  night?: boolean; frame?: number; own?: readonly Furniture[]; wall?: Furniture | null; floor?: Furniture | null;
  /** The TV: 0 off, 1 to 5 a channel. */
  tv?: number;
  /** Where the owner has put things, which way they face and their colors. */
  layout?: HomeLayout;
  /** The thing being moved right now: its patch of floor lights up, green when it fits. When it does not fit
      (`blocked`), the patch is red and the thing itself turns red too, since most of the patch is hidden under it. */
  pick?: Furniture | null; blocked?: boolean;
  /** Also record which thing each cell belongs to (`grid.own`), for taps. */
  owners?: boolean;
}

/** The room with its owner standing in it. `own` is what they have bought; `wall` and `floor` are the ones in use.
    Neglect shows indoors too. At night the window goes dark and the room stays lit.
    Everything is drawn where it came unless `layout` says otherwise, and from the back of the room to the front. */
export function roomScene(look: Look, slot: number, health: Health | null, opts: RoomOpts = {}): Grid {
  const frame = opts.frame ?? 0, pal = LADIES[slot % LADIES.length], c = ctx(pal, look, frame, opts.tv ?? 0, { owners: opts.owners }), { g, P, quad, line } = c;
  const has = (id: Furniture) => (opts.own ?? []).includes(id), app = appearance(health), layout = opts.layout ?? {};
  const pick = opts.pick && SPOT[opts.pick] ? opts.pick : null, glow = opts.blocked ? "#f7a396" : "#a8e6b4";
  let picked: [number, number, number] | null = null;
  const set = (id: Furniture, draw: (c: Ctx) => void) => { const cells = setDown(c, id, layout[id], draw, id === pick && opts.blocked ? "#f0626e" : null); if (id === pick) picked = cells; };
  const pet = (id: Furniture, bedTop = 4, sofaTop = -1) => (x: Ctx) => drawPet(x, id, bedTop, sofaTop);
  drawWalls(c, opts.wall ?? null);
  drawWindows(c, !!opts.night);
  // the grey cat keeps to the window sill
  if (has("cat_grey")) drawPet(c, "cat_grey", 4, -1);
  // door (right wall): tall, with a thin frame, two panels, a knob, a small window over it, and a light switch beside it
  const panel = mul(pal.accent, 0.86), [d0, d1] = DOOR, top = DOOR_H + 1 + TRANSOM + 1;
  quad(pal.accent, P(d0, 0), P(d1, 0), P(d1, 0, DOOR_H), P(d0, 0, DOOR_H));
  for (const [z0, z1] of [[4, 16], [20, 36]]) for (const [a, b] of [[P(d0 + 0.1, 0, z0), P(d1 - 0.1, 0, z0)], [P(d0 + 0.1, 0, z1), P(d1 - 0.1, 0, z1)], [P(d0 + 0.1, 0, z0), P(d0 + 0.1, 0, z1)], [P(d1 - 0.1, 0, z0), P(d1 - 0.1, 0, z1)]]) line(panel, a, b);
  quad(opts.night ? GLASS.night : GLASS.day, P(d0, 0, DOOR_H + 1), P(d1, 0, DOOR_H + 1), P(d1, 0, top), P(d0, 0, top));
  if (opts.night) { const [x, y] = P(d0 + 0.3, 0, DOOR_H + 6); put(g, x, y, GLASS.star); }
  else line(GLASS.glint, P(d0 + 0.14, 0, DOOR_H + 7), P(d0 + 0.26, 0, DOOR_H + 4));
  for (const [a, b] of [[P(d0 - 0.02, 0), P(d0 - 0.02, 0, top)], [P(d1 + 0.02, 0), P(d1 + 0.02, 0, top)], [P(d0 - 0.02, 0, top), P(d1 + 0.02, 0, top)], [P(d0 - 0.02, 0, DOOR_H + 1), P(d1 + 0.02, 0, DOOR_H + 1)]]) line(FRAME, a, b);
  { const [x, y] = P(d0 + 0.06, 0, 18); put(g, x, y, "#f6c25b"); put(g, x, y - 1, "#fff1b8"); }
  { const [x, y] = P(d0 - 0.14, 0, 23); put(g, x, y, "#fffaf0"); put(g, x, y - 1, "#c9c2d6"); put(g, x, y - 2, "#fffaf0"); }
  // The patch that lights up under the thing being moved: on its wall, or on the floor a little wider than it is.
  const mark = () => {
    if (!pick) return;
    const [i0, i1, j0, j1] = placed(pick, layout[pick]).rect, hang = HANGS[pick], m = 0.09, lo = (v: number) => Math.max(0, v - m), hi = (v: number) => Math.min(N, v + m);
    if (!hang) quad(glow, P(lo(i0), lo(j0)), P(hi(i1), lo(j0)), P(hi(i1), hi(j1)), P(lo(i0), hi(j1)));
    else if (j1 - j0 > i1 - i0) quad(glow, P(0, lo(j0), hang[0] - 2), P(0, hi(j1), hang[0] - 2), P(0, hi(j1), hang[1] + 2), P(0, lo(j0), hang[1] + 2));
    else quad(glow, P(lo(i0), 0, hang[0] - 2), P(hi(i1), 0, hang[0] - 2), P(hi(i1), 0, hang[1] + 2), P(lo(i0), 0, hang[1] + 2));
  };
  const flat = pick === "rug" || pick === "rug_check";
  if (pick && HANGS[pick]) mark();
  for (const id of ["picture", "shelf", "lamp_donut"] as const) if (has(id)) set(id, DRAW[id]!);
  drawFloor(c, opts.floor ?? null);
  if (flat) mark();
  for (const id of ["rug", "rug_check"] as const) if (has(id)) set(id, DRAW[id]!);
  if (pick && !flat && !HANGS[pick]) mark();

  // Everything that stands on the floor, then sorted from the back of the room to the front.
  const things: { rect: Rect; paint: () => void }[] = [];
  const stand = (id: Furniture, draw: (c: Ctx) => void) => things.push({ rect: placed(id, layout[id]).rect, paint: () => set(id, draw) });
  // The bed, or the mattress everyone starts with. The black cat sits on whichever it is.
  const bedTop = has("bed") ? 10 : 4;
  stand("bed", x => { if (has("bed")) DRAW.bed!(x); else mattress(x); if (has("cat_black")) drawPet(x, "cat_black", bedTop, -1); });
  for (const id of ["tank", "tv", "cat_tabby", "cat_siamese", "plant", "dog_brown", "lamp", "lamp_globe"] as const) if (has(id)) stand(id, DRAW[id] ?? pet(id));
  // The maltipoo sits on the sofa that is out, or on the floor where a sofa would be.
  const sofas = (["sofa_curvy", "sofa_low", "sofa_cord"] as const).filter(has), seat = has("sofa_low") ? "sofa_low" : sofas.at(-1) ?? null;
  for (const id of sofas) stand(id, x => { DRAW[id]!(x); if (id === seat && has("dog_maltipoo")) drawPet(x, "dog_maltipoo", bedTop, id === "sofa_low" ? 9 : 8); });
  if (!seat && has("dog_maltipoo")) stand("dog_maltipoo", pet("dog_maltipoo"));
  if (has("lamp_floor")) stand("lamp_floor", DRAW.lamp_floor!);
  things.push({ rect: RESIDENT, paint: () => {
    const at = P(STAND[0], STAND[1]).map(Math.round) as Pt;
    if (app.dirt === "poop") for (const [dx, dy] of [[-17, 3], [13, 6]]) stamp(g, POOP, at[0] + dx, at[1] + dy - 4);
    stamp(g, character(look, { face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", tomatoed: app.splat, blink: frame % 19 === 0 }), at[0] - 8, at[1] - 22, null, "c");
    if (app.dirt === "stink" || app.dirt === "poop") {
      stamp(g, STINK[frame % 2], at[0] - 12, at[1] - 20, null, "c"); stamp(g, STINK[(frame + 1) % 2], at[0] + 11, at[1] - 17, null, "c");
      stamp(g, FLY_A, at[0] + 12 + (frame % 4 < 2 ? 0 : 1), at[1] - 27, null, "c"); stamp(g, FLY_A, at[0] - 15, at[1] - 9 + (frame % 4 < 2 ? 0 : 1), null, "c");
    }
  } });
  for (const id of ["cat", "luigi", "dog_shepherd", "dog_wiener", "dog_golden"] as const) if (has(id)) stand(id, DRAW[id] ?? pet(id));
  for (const thing of backToFront(things)) thing.paint();
  if (picked) { const [left, right, top] = picked as [number, number, number]; stamp(g, PICK_ARROW, Math.floor((left + right) / 2) - 3, top - 7 + (frame % 8 < 4 ? 0 : 1)); }
  return g;
}

function crop(g: Grid): Grid {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.cells[y][x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const out = blank(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.cells[y][x]) put(out, x - x0, y - y0, g.cells[y][x]!);
  return out;
}

const icons = new Map<string, Grid>();
/** One thing from the shop on its own, cropped, for the shop list: a piece of furniture, a pet, or a
    small sample of a wall or a floor. `id` null with a kind is the wall or floor every home starts with.
    Colors follow the home and its owner. */
export function furnitureIcon(id: Furniture | null, look: Look, slot: number, kind: "wall" | "floor" | null = null, color: string | null = null, turn = false): Grid {
  const key = `${id ?? kind}|${slot % LADIES.length}|${look.top}|${color}|${turn}`;
  let out = icons.get(key);
  if (out) return out;
  const c = ctx(LADIES[slot % LADIES.length], look, 0, 1, { tint: color }), what = id ? kindOf(id) : kind;
  if (what === "wall") drawWalls(c, id, 0.75, 22);
  else if (what === "floor") drawFloor(c, id, 0.75);
  else if (id && turn && SPOT[id]) setDown(c, id, { turn, color: color ?? undefined }, DRAW[id] ?? (x => drawPet(x, id, 4, -1)));
  else if (id) (DRAW[id] ?? (x => drawPet(x, id, 4, -1)))(c);
  out = crop(c.g);
  icons.set(key, out);
  return out;
}
