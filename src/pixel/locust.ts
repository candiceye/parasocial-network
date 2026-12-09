/* Locust staff: the shop item, and the swarm it sends through one block of the town. */
import { fromRows, type Grid } from "./grid";

const PAL = { g: "#9db34a", G: "#c9dc7a", k: "#5f7030", w: "#eef3cf", b: "#a87650", B: "#c79566" };

/** A wooden staff with a locust perched on top. */
export const STAFF_ITEM = fromRows([
  ".....k.k..",
  "......gg..",
  ".....gGGg.",
  ".....gGkgw",
  "......ggw.",
  ".....Bb...",
  "....Bb....",
  "...Bb.....",
  "..Bb......",
  ".Bb.......",
  "bb........",
], PAL, "locust staff");

const FLY = [
  fromRows(["w.w.", "gGgk"], PAL, "locust flying a"), fromRows([".w..", "gGgk"], PAL, "locust flying b"),
  fromRows([".w.w", "kgGg"], PAL, "locust flying c"), fromRows(["..w.", "kgGg"], PAL, "locust flying d"),
];
const REST = [
  fromRows(["gGgk", "k.k."], PAL, "locust resting a"), fromRows(["kgGg", ".k.k"], PAL, "locust resting b"),
  fromRows(["kk", "gG", "gg"], PAL, "locust resting c"),
];

/** How many steps the swarm takes to cross a block. */
export const SWARM_STEPS = 36;
const rnd = (n: number) => { let h = (n * 374761393) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Painting cell by cell (not stamp) leaves tap targets and character tinting exactly as they were.
function paint(g: Grid, s: Grid, x0: number, y0: number) {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const c = s.cells[y][x], X = x0 + x, Y = y0 + y;
    if (c && X >= 0 && Y >= 0 && X < g.w && Y < g.h) g.cells[Y][X] = c;
  }
}

// Around one resident: on the house behind them, on them, and on the ground at their feet.
// Offsets are from the name anchor (30 cells above the feet), for a home on the east street.
const SPOTS: [number, number][] = [
  [20, -24], [35, -9], [15, 1], [41, -31], [28, -40], [24, 8],      // house wall and roof
  [-3, 8], [4, 19],                                                  // on the person
  [-17, 38], [12, 41], [-6, 46], [27, 31], [-28, 33], [2, 35],       // ground
];

export interface LocustVictim { x: number; y: number; slot: number }

/** Draw today's locusts. `step` is set while the swarm is still flying through (0 to SWARM_STEPS). */
export function drawLocusts(g: Grid, victims: LocustVictim[], step?: number) {
  if (!victims.length) return;
  const line = [...victims].sort((a, b) => a.x - b.x);
  const a = line[0], z = line[line.length - 1];
  const len = Math.max(60, Math.hypot(z.x - a.x, z.y - a.y));
  // The street runs down to the right on the east block and down to the left on the west block.
  const east = victims[0].slot % 2 === 0;
  const ux = east ? 0.894 : -0.894, uy = 0.447;
  const start = east ? a : z;
  const flying = step !== undefined && step < SWARM_STEPS;
  const head = flying ? -0.3 * len + (step! / SWARM_STEPS) * (len * 1.75) : Infinity;   // how far down the street the cloud is

  victims.forEach(v => {
    const along = (v.x - start.x) * ux + (v.y - start.y) * uy;
    if (along > head) return;                       // the swarm has not reached this home yet
    SPOTS.forEach(([dx, dy], n) => {
      if (rnd(v.slot * 31 + n) < 0.3) return;       // each home keeps a different handful
      const jx = Math.round(rnd(v.slot * 17 + n * 5) * 4), jy = Math.round(rnd(v.slot * 13 + n * 3) * 3);
      paint(g, REST[(v.slot + n) % 3], v.x + (east ? dx : -dx - 3) + jx, v.y + dy + jy);
    });
  });
  if (!flying) return;
  const cx = start.x + ux * head, cy = start.y + uy * head + 26;
  for (let n = 0; n < 150; n++) {
    const along = (rnd(n * 3 + 1) + rnd(n * 5 + 2) + rnd(n * 7 + 3) - 1.5) * len * 0.42;
    const across = (rnd(n * 11 + 4) + rnd(n * 13 + 5) - 1) * 30, lift = rnd(n * 17 + 6) * 46;
    const flutter = ((step! + n) % 3) - 1;
    paint(g, FLY[(n + step!) % 4], Math.round(cx + ux * along - uy * across), Math.round(cy + uy * along + ux * across * 0.5 - lift + flutter));
  }
}
