/* Layered backdrop behind the town. Built back to front, in cells:
     sky bands, stars, far hills, far skyline, near skyline, tree line, park meadow
     (stripes, pond, trees, bushes, flowers).
   Parallax: each layer shifts by a whole number of cells with the camera, so every
   cell stays one solid color. Scenery is drawn in daytime colors, tinted for the time
   of day (windows glow at night), then the empty sky is filled with banded sky colors. */
import { blank, fromRows, stamp, type Grid } from "./grid";
import { mix } from "./color";
import { applyPhase, PHASES } from "./phase";
import type { Phase } from "../../shared/time";

function hash(a: number, b: number) { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

const px = (g: Grid, x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.cells[y][x] = c; };
const box = (g: Grid, x: number, y: number, w: number, h: number, c: string) => {
  for (let yy = Math.max(0, y); yy < Math.min(g.h, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(g.w, x + w); xx++) g.cells[yy][xx] = c;
};

/** Deterministic run of segments along an endless strip (same layout whatever the viewport). */
function segments(seed: number, from: number, to: number, minW: number, maxW: number, gap: number) {
  const out: { x: number; w: number; r: number; i: number }[] = [];
  let x = -900, i = 0;
  while (x < to) {
    const w = minW + Math.floor(hash(seed, i) * (maxW - minW + 1));
    if (x + w > from) out.push({ x, w, r: hash(seed + 7, i), i });
    x += w + Math.floor(hash(seed + 13, i) * (gap + 1));
    i++;
  }
  return out;
}

const SKY_DAY = "#cfe8f4";
const TREE_BIG = fromRows([
  ".....gggg.....", "...gggggggg...", "..gggGgggggg..", ".ggggggGggggg.", "ggGggggggggGgg", "gggggGgggggggg",
  "ggggggggGggggg", ".ggggggggggg..", "..gdggggdgg...", "...ddddddd....", "......tt......", "......tt......", "......tt......",
], { g: "#7fba70", G: "#a3d28f", d: "#639a5a", t: "#9a7656" }, "backdrop tree");
const TREE_SMALL = fromRows([
  "...ggg...", "..gGggg..", ".ggggGgg.", ".ggggggg.", ".gdgggdg.", "..ddddd..", "....t....", "....t....", "....t....",
], { g: "#7fba70", G: "#a3d28f", d: "#639a5a", t: "#9a7656" }, "backdrop small tree");
const PINE = fromRows([
  "....g....", "...ggg...", "...gGg...", "..ggggg..", "..gGggg..", ".ggggggg.", ".ggGgggg.", "ggggggggg", "ggggGgggg", "....t....", "....t....",
], { g: "#5f9d68", G: "#82bb83", t: "#8a6a4e" }, "backdrop pine");
const BUSH = fromRows(["..ggg..", ".gGggg.", "gggggGg", ".ggggg."], { g: "#78b46c", G: "#9dce8a" }, "backdrop bush");
const FLOWER_P = fromRows(["p.", ".y"], { p: "#f5abc9", y: "#f9df7e" }, "flower");
const FLOWER_W = fromRows([".w", "y."], { w: "#ffffff", y: "#f9df7e" }, "flower");

const MID_WALLS: [string, string][] = [
  ["#f5bfa8", "#cf8a76"], ["#f7dc9a", "#cfa95f"], ["#b3dcc8", "#7aae96"], ["#cfc0ee", "#9c8bc6"],
  ["#a9cdee", "#759cc6"], ["#f5b9cf", "#cc829e"], ["#d6e8a6", "#a2ba70"], ["#f3cfa2", "#c99a68"],
];
const FAR_WALLS = ["#c9d6ee", "#d3cbe8", "#d8e0f0", "#cbdbe9"];

function building(g: Grid, x: number, base: number, w: number, hgt: number, r: number, wall: string, side: string, roof: string, win: string, lit: number, seed: number) {
  const top = base - hgt;
  box(g, x, top, w, hgt, wall);
  box(g, x + w - Math.max(2, Math.floor(w / 4)), top, Math.max(2, Math.floor(w / 4)), hgt, side);   // shaded right side
  if (r < 0.34) { /* flat roof with a rim */ box(g, x, top - 1, w, 1, roof); if (w > 9) box(g, x + 2, top - 3, 3, 2, roof); }
  else if (r < 0.58) { for (let k = 0; k < Math.ceil(w / 2); k++) box(g, x + k, top - 1 - k, w - 2 * k, 1, roof); }       // pitched roof
  else if (r < 0.72) { box(g, x + 2, top - 5, w - 4, 5, wall); box(g, x + w - 4, top - 5, 2, 5, side); box(g, x + 1, top - 6, w - 2, 1, roof); } // stepped
  else if (r < 0.85) { const rr = Math.floor(w / 2); for (let k = 0; k < rr; k++) { const half = Math.round(Math.sqrt(rr * rr - k * k)); box(g, x + rr - half, top - 1 - (rr - k), 2 * half, 1, k < 2 ? roof : wall); } }     // dome
  else { box(g, x + Math.floor(w / 2), top - 9, 1, 9, roof); box(g, x + Math.floor(w / 2) - 1, top - 3, 3, 1, roof); }     // spire
  for (let wy = top + 3; wy < base - 2; wy += 4) for (let wx = x + 2; wx < x + w - 3; wx += 3) {
    const l = hash(wx + seed, wy) < lit;
    px(g, wx, wy, l ? "#ffe9a3" : win); px(g, wx + 1, wy, l ? "#ffe9a3" : win);
    px(g, wx, wy + 1, l ? "#ffe9a3" : win); px(g, wx + 1, wy + 1, l ? "#ffe9a3" : win);
  }
}

export interface BackdropShift { far: number; mid: number; near: number; y: number }

export function drawBackdrop(vw: number, vh: number, phase: Phase, shift: BackdropShift): Grid {
  const g = blank(vw, vh, null);
  const lit = PHASES[phase].lit;
  const horizon = Math.round(vh * 0.4) + shift.y;
  const night = phase === "night";

  // stars (glow, never tinted)
  if (night) for (let y = 0; y < horizon - 6; y++) for (let x = 0; x < vw; x++) if (hash(x + shift.far * 0, y * 7 + 3) < 0.008) px(g, x, y, "#fffbe6");

  // far hills
  for (let x = 0; x < vw; x++) {
    const vx = x - shift.far;
    const top = horizon - 4 - Math.round(5 * Math.sin(vx * 0.031 + 1.2) + 3 * Math.sin(vx * 0.074 + 0.4));
    box(g, x, top, 1, horizon + 24 - top, mix("#b9cde6", SKY_DAY, 0.45));
  }
  // far skyline (hazy)
  for (const s of segments(11, -shift.far - 40, vw - shift.far + 40, 6, 12, 2)) {
    const hgt = 14 + Math.floor(s.r * 26);
    const wall = mix(FAR_WALLS[s.i % FAR_WALLS.length], SKY_DAY, 0.3);
    building(g, s.x + shift.far, horizon + 3, s.w, hgt, s.r, wall, mix(wall, "#8aa0c8", 0.25), mix(wall, "#8aa0c8", 0.35), mix(wall, "#8aa0c8", 0.3), lit * 0.5, s.i);
  }
  // near skyline (pastel, windows glow at night)
  for (const s of segments(23, -shift.mid - 40, vw - shift.mid + 40, 8, 16, 3)) {
    const hgt = 12 + Math.floor(hash(23, s.i + 99) * 26);
    const [wall, roof] = MID_WALLS[s.i % MID_WALLS.length];
    building(g, s.x + shift.mid, horizon + 12, s.w, hgt, s.r, mix(wall, SKY_DAY, 0.12), mix(wall, "#7b6fa8", 0.22), roof, "#7f9fc4", lit, s.i + 500);
  }
  // tree line (round canopies with a lighter top)
  for (const s of segments(37, -shift.near - 40, vw - shift.near + 40, 7, 13, 0)) {
    const r = 3 + Math.floor(s.r * 4), cx = s.x + shift.near + Math.floor(s.w / 2), base = horizon + 20;
    const dark = s.i % 2 ? "#6aa862" : "#5f9d68", light = s.i % 2 ? "#8bc77c" : "#82bb83";
    for (let yy = -r; yy <= r; yy++) for (let xx = -r - 1; xx <= r + 1; xx++) if (xx * xx * 0.8 + yy * yy <= r * r + 1) px(g, cx + xx, base - r - 3 + yy, (yy < -r / 3 && xx < r / 2) ? light : dark);
    box(g, cx, base - 3, 1, 3, "#7a5c44");
  }

  // park meadow: mown stripes get thicker toward the viewer
  const meadowTop = horizon + 20;
  for (let y = meadowTop; y < vh; y++) {
    const d = y - meadowTop, band = Math.floor(Math.sqrt(d / 2.2));
    box(g, 0, y, vw, 1, band % 2 ? "#8cc47d" : "#94ca85");
  }
  // winding path
  for (let y = meadowTop + 2; y < vh; y++) {
    const d = y - meadowTop, cx = Math.round(vw * 0.5 + 34 * Math.sin(d * 0.045) + shift.near), half = 2 + Math.floor(d * 0.07);
    box(g, cx - half, y, half * 2, 1, "#eadfca"); px(g, cx - half, y, "#d9ccb0"); px(g, cx + half - 1, y, "#d9ccb0");
  }
  // pond
  const pondX = 36 + shift.near, pondY = meadowTop + Math.round((vh - meadowTop) * 0.55);
  for (let yy = -6; yy <= 6; yy++) for (let xx = -16; xx <= 16; xx++) {
    const v = (xx * xx) / 256 + (yy * yy) / 36; if (v <= 1) px(g, pondX + xx, pondY + yy, v > 0.82 ? "#a9dbe8" : "#7fc0d8");
  }
  px(g, pondX - 5, pondY - 2, "#d6f0f7"); px(g, pondX - 4, pondY - 2, "#d6f0f7"); px(g, pondX + 6, pondY + 1, "#d6f0f7");

  // trees, bushes and flowers scattered on a jittered grid, far ones small
  type Prop = { x: number; y: number; k: number };
  const props: Prop[] = [];
  const CW = 46, CH = 36;
  for (let gy = 0; gy < Math.ceil((vh - meadowTop) / CH) + 1; gy++) for (let gx = Math.floor((-shift.near - 40) / CW); gx < Math.ceil((vw - shift.near + 40) / CW); gx++) {
    const r = hash(gx, gy + 31); if (r < 0.28) continue;
    const x = gx * CW + Math.floor(hash(gx, gy + 5) * CW) + shift.near, y = meadowTop + 10 + gy * CH + Math.floor(hash(gx + 9, gy) * CH * 0.8);
    if (y > vh - 2) continue;
    props.push({ x, y, k: Math.floor(hash(gx + 3, gy + 77) * 100) });
  }
  props.sort((a, b) => a.y - b.y);
  for (const p of props) {
    const far = p.y < meadowTop + 50;
    const t = p.k % 10;
    if (t < 3) stamp(g, PINE, p.x - 4, p.y - PINE.h);
    else if (t < 7) { const s = far ? TREE_SMALL : TREE_BIG; stamp(g, s, p.x - Math.floor(s.w / 2), p.y - s.h); }
    else if (t < 9) stamp(g, BUSH, p.x - 3, p.y - BUSH.h);
    else { for (let k = 0; k < 6; k++) stamp(g, k % 2 ? FLOWER_P : FLOWER_W, p.x + Math.floor(hash(p.k, k) * 14) - 7, p.y - Math.floor(hash(p.k + 1, k) * 6)); }
  }

  applyPhase(g, phase);

  // sky bands fill whatever is still empty (hard steps, deepest at the top)
  const sky = PHASES[phase].sky;
  const deep = ({ sunrise: "#e59ab8", day: "#9ccfec", afternoon: "#f0c27c", night: "#161c44" } as Record<Phase, string>)[phase];
  const bands = 6, span = horizon + 28;
  for (let y = 0; y < vh; y++) {
    const k = Math.min(bands - 1, Math.floor((y / span) * bands));
    const c = mix(sky, deep, 0.75 * (1 - k / (bands - 1)));
    for (let x = 0; x < vw; x++) if (!g.cells[y][x]) g.cells[y][x] = c;
  }
  return g;
}
