/* The inside of someone's home, in the same tilted view as the town: a small cutaway room in the
   house's own colors. Every home starts with a mattress on the floor; everything else is furniture
   from the furniture shop, and each piece has one fixed spot. */
import { blank, fillPoly, fromRows, put, stamp, type Grid, type Pt } from "./grid";
import { character, type Look } from "./character";
import { mix, mul } from "./color";
import { LADIES, type LadyPalette } from "./painted-lady";
import { FLY_A, HEART, POOP, SHRUB, STINK } from "./props";
import { appearance, type Health } from "../../shared/health";
import type { Furniture } from "../../shared/furniture";

const N = 2.5, HW = 24, HH = 12, WALL = 46;
export const ROOM_W = N * 48 + 2, ROOM_H = WALL + N * 24 + 14;
const OX = ROOM_W / 2, OY = WALL + 3;
const WOOD = ["#c99a68", "#a87650", "#e0b483"], TABLE = ["#b98a5c", "#9a6d48", "#d1a674"];
const CAT = fromRows(["o.....o..", "oo...oo..", "ooooooo..", "okoooko..", "ooopooo..", ".ooooo..o", ".owwwo..d", ".owwwo.oo", ".ooooooo."],
  { o: "#f0a35e", d: "#d98a48", k: "#2b2540", p: "#f58a9b", w: "#fff6ea" }, "cat");
/** A little house, for the round button that leads inside. */
export const HOME_ICON = fromRows([".....rr.....", "....rrrr....", "...rrrrrr...", "..rrrrrrrr..", ".rrrrrrrrrr.", "..wwwwwwww..", "..wwwddwbw..", "..wwwddwbw..", "..wwwddwww..", "..wwwddwww.."],
  { r: "#e8806f", w: "#fff6ea", d: "#4f9d9a", b: "#a9d5ee" }, "home icon");

interface Ctx {
  g: Grid; pal: LadyPalette; look: Look; frame: number;
  /** Room coordinates (in floor tiles, z up) to the cell they land on. */
  P: (i: number, j: number, z?: number) => Pt;
  quad: (c: string, ...pts: Pt[]) => void;
  /** A box seen from the front: its left face (+j side), right face (+i side) and top. */
  box: (i0: number, i1: number, j0: number, j1: number, z0: number, z1: number, cols: string[]) => void;
}
function ctx(pal: LadyPalette, look: Look, frame: number): Ctx {
  const g = blank(ROOM_W, ROOM_H);
  const P = (i: number, j: number, z = 0): Pt => [OX + (i - j) * HW, OY + (i + j) * HH - z];
  const quad = (c: string, ...pts: Pt[]) => fillPoly(g, pts, c);
  const box: Ctx["box"] = (i0, i1, j0, j1, z0, z1, [left, right, top]) => {
    quad(left, P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1), P(i0, j1, z1));
    quad(right, P(i1, j0, z0), P(i1, j1, z0), P(i1, j1, z1), P(i1, j0, z1));
    quad(top, P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1));
  };
  return { g, P, quad, box, pal, look, frame };
}

const DRAW: Record<Furniture, (c: Ctx) => void> = {
  picture: ({ g, P, quad, pal }) => {
    quad(pal.trim, P(0, 1.85, 22), P(0, 2.3, 22), P(0, 2.3, 36), P(0, 1.85, 36));
    quad("#fff1f3", P(0, 1.9, 24), P(0, 2.25, 24), P(0, 2.25, 34), P(0, 1.9, 34));
    const [x, y] = P(0, 2.075, 29); stamp(g, HEART, Math.round(x) - 2, Math.round(y) - 2);
  },
  shelf: ({ box }) => {
    box(0.35, 1.4, 0, 0.14, 26, 28, WOOD);
    ([["#e8806f", 0.42, 9], ["#7fb0e0", 0.52, 8], ["#f2d98c", 0.62, 9], ["#9cc5a8", 0.72, 7]] as [string, number, number][]).forEach(([c, i, h]) =>
      box(i, i + 0.09, 0.02, 0.12, 28, 28 + h, [c, mul(c, 0.85), mix(c, "#ffffff", 0.3)]));
    box(1.08, 1.24, 0.03, 0.11, 28, 33, ["#f6c25b", "#d9a43c", "#fff1b8"]);
  },
  rug: ({ P, quad, pal }) => {
    quad(pal.accent, P(0.95, 0.9), P(2.2, 0.9), P(2.2, 2.1), P(0.95, 2.1));
    quad(mix(pal.accent, "#ffffff", 0.4), P(1.08, 1.03), P(2.07, 1.03), P(2.07, 1.97), P(1.08, 1.97));
    quad(pal.accent, P(1.2, 1.15), P(1.95, 1.15), P(1.95, 1.85), P(1.2, 1.85));
  },
  // Headboard, frame, mattress, a blanket in the color of their top, and the pillow.
  bed: ({ box, look }) => {
    box(0.06, 0.8, 0.2, 0.27, 0, 17, WOOD);
    box(0.06, 0.8, 0.27, 1.75, 0, 5, WOOD);
    box(0.06, 0.8, 0.27, 1.75, 5, 9, ["#f3ecdc", "#dcd3c0", "#fffaf0"]);
    box(0.06, 0.8, 0.8, 1.75, 5, 10, [mul(look.top, 0.9), mul(look.top, 0.8), look.top]);
    box(0.16, 0.7, 0.32, 0.64, 9, 12, ["#e9e3f2", "#d2cbe0", "#ffffff"]);
  },
  tank: ({ g, P, quad, box, frame }) => {
    box(0.95, 1.6, 0.06, 0.42, 0, 9, TABLE);
    box(1.0, 1.55, 0.1, 0.38, 9, 18, ["#9fd7e8", "#84c3d8", "#c9eef6"]);
    quad("#e9dfcf", P(1.0, 0.38, 9), P(1.55, 0.38, 9), P(1.55, 0.38, 10.6), P(1.0, 0.38, 10.6));
    const swim = [0, 0.08, 0.16, 0.24, 0.16, 0.08][Math.floor(frame / 3) % 6], [x, y] = P(1.12 + swim, 0.38, 14);
    put(g, x, y, "#f3955e"); put(g, x + 1, y, "#f3955e"); put(g, x - 1, y - 1, "#f9cf7e");
    const [bx, by] = P(1.45, 0.38, 13 + (frame % 4)); put(g, bx, by, "#eefbff");
  },
  lamp: ({ g, P, box }) => {
    box(0.1, 0.5, 1.9, 2.3, 0, 10, TABLE);
    for (let z = 10; z < 15; z++) { const [x, y] = P(0.3, 2.1, z); put(g, x, y, "#8a7aa6"); }
    box(0.2, 0.4, 2.0, 2.2, 15, 20, ["#ffe9a3", "#ffd98a", "#fff3c4"]);
  },
  cat: ({ g, P, frame }) => { const [x, y] = P(1.1, 2.0); stamp(g, CAT, Math.round(x) - 4, Math.round(y) - 8 + (frame % 14 < 1 ? -1 : 0)); },
  plant: ({ g, P, box }) => {
    box(2.12, 2.37, 1.22, 1.47, 0, 6, ["#d98a66", "#bf7352", "#eaa583"]);
    const [x, y] = P(2.245, 1.345, 6); stamp(g, SHRUB, Math.round(x) - 6, Math.round(y) - 6);
  },
};

/** The room with its owner standing in it. `own` is the furniture they have bought. Neglect shows indoors too. */
export function roomScene(look: Look, slot: number, health: Health | null, opts: { night?: boolean; frame?: number; own?: readonly Furniture[] } = {}): Grid {
  const frame = opts.frame ?? 0, pal = LADIES[slot % LADIES.length], c = ctx(pal, look, frame), { g, P, quad, box } = c;
  const has = (id: Furniture) => (opts.own ?? []).includes(id), app = appearance(health);
  const wallL = mix(pal.body, "#ffffff", 0.45), wallR = mul(wallL, 0.93), sky = opts.night ? "#2b3270" : "#cfe8f5";
  // walls, each with a baseboard
  quad(wallL, P(0, 0), P(0, N), P(0, N, WALL), P(0, 0, WALL));
  quad(wallR, P(0, 0), P(N, 0), P(N, 0, WALL), P(0, 0, WALL));
  quad(pal.trim, P(0, 0), P(0, N), P(0, N, 3), P(0, 0, 3));
  quad(mul(pal.trim, 0.93), P(0, 0), P(N, 0), P(N, 0, 3), P(0, 0, 3));
  // window (left wall): the room stays lit at night, only the sky outside goes dark
  quad(pal.trim, P(0, 0.55, 20), P(0, 1.55, 20), P(0, 1.55, 40), P(0, 0.55, 40));
  quad(sky, P(0, 0.63, 22), P(0, 1.47, 22), P(0, 1.47, 38), P(0, 0.63, 38));
  quad(pal.trim, P(0, 1.02, 22), P(0, 1.08, 22), P(0, 1.08, 38), P(0, 1.02, 38));
  quad(pal.trim, P(0, 0.63, 29.4), P(0, 1.47, 29.4), P(0, 1.47, 30.6), P(0, 0.63, 30.6));
  if (opts.night) for (const [j, z] of [[0.8, 34], [1.3, 26], [1.25, 35]]) { const [x, y] = P(0, j, z); put(g, x, y, "#fff6d8"); }
  // door (right wall)
  quad(mul(pal.trim, 0.93), P(1.68, 0), P(2.32, 0), P(2.32, 0, 36), P(1.68, 0, 36));
  quad(pal.accent, P(1.74, 0), P(2.26, 0), P(2.26, 0, 34), P(1.74, 0, 34));
  quad(mul(pal.accent, 0.88), P(1.82, 0, 6), P(2.18, 0, 6), P(2.18, 0, 14), P(1.82, 0, 14));
  quad(mul(pal.accent, 0.88), P(1.82, 0, 18), P(2.18, 0, 18), P(2.18, 0, 30), P(1.82, 0, 30));
  { const [x, y] = P(1.84, 0, 16); put(g, x, y, "#f6c25b"); put(g, x, y + 1, "#f6c25b"); }
  for (const id of ["picture", "shelf"] as const) if (has(id)) DRAW[id](c);
  // floor: wooden planks, and the slab's two front edges
  for (let k = 0; k < N * 4; k++) quad(k % 2 ? "#dcb07c" : "#e6bd8a", P(k / 4, 0), P(Math.min(N, (k + 1) / 4), 0), P(Math.min(N, (k + 1) / 4), N), P(k / 4, N));
  quad("#c19a72", P(0, N), P(N, N), P(N, N, -6), P(0, N, -6));
  quad("#a07c5c", P(N, 0), P(N, N), P(N, N, -6), P(N, 0, -6));
  if (has("rug")) DRAW.rug(c);
  // Everyone starts with a mattress on the floor.
  if (has("bed")) DRAW.bed(c);
  else { box(0.1, 0.78, 0.3, 1.72, 0, 4, ["#f3ecdc", "#dcd3c0", "#fffaf0"]); box(0.18, 0.68, 0.34, 0.64, 4, 7, ["#e9e3f2", "#d2cbe0", "#ffffff"]); }
  for (const id of ["tank", "lamp"] as const) if (has(id)) DRAW[id](c);
  // the person
  const at = P(1.5, 1.55).map(Math.round) as Pt;
  if (app.dirt === "poop") for (const [dx, dy] of [[-17, 3], [13, 6]]) stamp(g, POOP, at[0] + dx, at[1] + dy - 4);
  stamp(g, character(look, { face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", tomatoed: app.splat, blink: frame % 19 === 0 }), at[0] - 8, at[1] - 22, null, "c");
  if (app.dirt === "stink" || app.dirt === "poop") {
    stamp(g, STINK[frame % 2], at[0] - 12, at[1] - 20, null, "c"); stamp(g, STINK[(frame + 1) % 2], at[0] + 11, at[1] - 17, null, "c");
    stamp(g, FLY_A, at[0] + 12 + (frame % 4 < 2 ? 0 : 1), at[1] - 27, null, "c"); stamp(g, FLY_A, at[0] - 15, at[1] - 9 + (frame % 4 < 2 ? 0 : 1), null, "c");
  }
  for (const id of ["cat", "plant"] as const) if (has(id)) DRAW[id](c);
  return g;
}

const icons = new Map<string, Grid>();
/** One piece of furniture on its own, cropped, for the shop list. Colors follow the home and its owner. */
export function furnitureIcon(id: Furniture, look: Look, slot: number): Grid {
  const key = `${id}|${slot % LADIES.length}|${look.top}`;
  let out = icons.get(key);
  if (out) return out;
  const c = ctx(LADIES[slot % LADIES.length], look, 0);
  DRAW[id](c);
  let x0 = ROOM_W, y0 = ROOM_H, x1 = -1, y1 = -1;
  for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) if (c.g.cells[y][x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  out = blank(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (c.g.cells[y][x]) put(out, x - x0, y - y0, c.g.cells[y][x]!);
  icons.set(key, out);
  return out;
}
