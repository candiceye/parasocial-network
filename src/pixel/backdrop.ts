/* Layered backdrop behind the town, back to front:
     1. sky bands, stars / sun / moon, drifting clouds      (the furthest layer: never moves with the map)
     2. far hills and a hazy far skyline                    (barely moves)
     3. a nearer pastel skyline and a tree line             (moves a little)
     4. the park meadow: stripes, pond, bushes, flowers (the ground: moves 1:1 with the town)
   Distant layers shift sideways only, by a whole number of cells, so every cell stays one
   solid color. Scenery is drawn in daytime colors and tinted for the time of day; lit
   windows, stars, sun and moon use glow colors that are never tinted (and are kept soft so
   the backdrop stays dim). The empty sky is filled with banded sky colors last. */
import { blank, fromRows, stamp, type Grid } from "./grid";
import { mix } from "./color";
import { applyPhase, EMISSIVE, PHASES } from "./phase";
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
/** Horizon height as a share of the screen, and where the meadow (under the tree line) starts. */
export const HORIZON = 0.3;
export const meadowLine = (lh: number) => Math.round(lh * HORIZON) + 20;
// soft glow colors (kept in EMISSIVE so the time-of-day tint leaves them alone)
export const LIT_WINDOW = "#d9b868", STAR = "#d8d8ee", MOON = "#e9e3c6";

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
  if (r < 0.34) { box(g, x, top - 1, w, 1, roof); if (w > 9) box(g, x + 2, top - 3, 3, 2, roof); }                          // flat roof with a rim
  else if (r < 0.58) { for (let k = 0; k < Math.ceil(w / 2); k++) box(g, x + k, top - 1 - k, w - 2 * k, 1, roof); }       // pitched roof
  else if (r < 0.72) { box(g, x + 2, top - 5, w - 4, 5, wall); box(g, x + w - 4, top - 5, 2, 5, side); box(g, x + 1, top - 6, w - 2, 1, roof); } // stepped
  else if (r < 0.85) { const rr = Math.floor(w / 2); for (let k = 0; k < rr; k++) { const half = Math.round(Math.sqrt(rr * rr - k * k)); box(g, x + rr - half, top - 1 - (rr - k), 2 * half, 1, k < 2 ? roof : wall); } } // dome
  else { box(g, x + Math.floor(w / 2), top - 9, 1, 9, roof); box(g, x + Math.floor(w / 2) - 1, top - 3, 3, 1, roof); }     // spire
  for (let wy = top + 3; wy < base - 2; wy += 4) for (let wx = x + 2; wx < x + w - 3; wx += 3) {
    const l = hash(wx + seed, wy) < lit, c = l ? LIT_WINDOW : win;
    px(g, wx, wy, c); px(g, wx + 1, wy, c); px(g, wx, wy + 1, c); px(g, wx + 1, wy + 1, c);
  }
}

/* A modern glass tower: shiny blue-teal glass, a darker rim on both sides, and one of four tops. Everything is mirrored left to right. */
function glassTower(g: Grid, x: number, base: number, w: number, h: number, top: 0 | 1 | 2 | 3, seed: number, lit: number) {
  const even = 2 * Math.round(w / 2), t0 = base - h, mid = even / 2;
  const hues = [
    ["#a9cdee", "#9ec4e8", "#88b0d8"],   // sky blue
    ["#f5b9cf", "#eeaec6", "#dd98b3"],   // pink
    ["#b3dcc8", "#a8d3bd", "#93c2aa"],   // mint
    ["#cfc0ee", "#c5b5e8", "#b09fd8"],   // lavender
    ["#f7dc9a", "#f0d18a", "#ddbb72"],   // butter
    ["#f5bfa8", "#eeb39b", "#dd9d84"],   // peach
  ][seed % 6];
  for (let y = t0; y < base; y++) {
    const k = y - t0;
    let inset = 0;
    if (top === 2) inset = k < 3 ? 2 : k < 6 ? 1 : 0;               // blocky setbacks
    const cut = top === 1 && k < 6 ? 6 - k : 0;                        // a flat roof sliced on one side
    const left = x + inset, ww = even - 2 * inset - cut;
    if (ww <= 0) continue;
    const band = Math.floor(k / 3) % 2 === 0;
    for (let i = 0; i < ww; i++) {
      const d = i === ww - 1 ? 0 : 9, core = false;   // only a thin shaded edge on the right
      const c = core ? "#dbe7f3" : d === 0 ? hues[2] : band ? hues[0] : hues[1];
      px(g, left + i, y, c);
    }
    // a glint that crosses the glass on a diagonal, mirrored

    if (lit > 0.3 && k > 4 && k % 3 === 1) for (let m = 0; ; m++) { const i1 = mid - 2 - 2 * m, i2 = mid + 1 + 2 * m; if (i1 < 2) break; if (hash(seed + k, m) < 0.55) { px(g, x + i1, y, LIT_WINDOW); px(g, x + i2, y, LIT_WINDOW); } }
  }
  if (top === 0) { box(g, x + 2, t0 - 2, even - 4, 2, "#8fb7d4"); box(g, x + mid - 1, t0 - 4, 2, 2, "#8fb7d4"); }       // roof boxes
  if (top === 3) { box(g, x + mid - 1, t0 - 8, 2, 8, "#c9d4e2"); }                                                    // antenna
  if (top === 2) px(g, x + mid, t0 - 1, "#f3fbff");
}

/* San Francisco skyline (mockup): the bay, the Marin hills and the Golden Gate Bridge on the
   left, downtown on the right with the Transamerica Pyramid and the Salesforce Tower. */
const GG = { leg: "#e8735a", shade: "#cc5d48", cable: "#d9644f", hanger: "#efa391" };
const HAZE = 0.62;   // how much sky the far bridge is mixed with
const GG_FAR = { leg: mix("#e8735a", "#cfe8f4", HAZE), shade: mix("#cc5d48", "#cfe8f4", HAZE), cable: mix("#d9644f", "#cfe8f4", HAZE), hanger: mix("#efa391", "#cfe8f4", HAZE) };
function sanFrancisco(g: Grid, vw: number, horizon: number, farS: number, midS: number, lit: number, small = false) {
  const bs = small ? 0.4 : 1;
  // Marin hills behind the bridge, then the bay
  for (let x = 0; x < vw; x++) {
    const vx = x - farS, fade = Math.max(0, Math.min(1, (vx - vw * 0.42) / (vw * 0.12)));
    const top = horizon - Math.round((1 - fade) * (9 + 4 * Math.sin(vx * 0.05 + 0.8) + 2 * Math.sin(vx * 0.13)));
    box(g, x, top, 1, horizon + 2 - top, mix("#a9c7b0", SKY_DAY, 0.35));
  }
  for (let y = horizon + 1; y < horizon + 24; y++) box(g, 0, y, vw, 1, (y - horizon) % 5 === 2 ? "#bfe0ee" : "#a8d0e6");

  const G = small ? GG_FAR : GG;
  // the Golden Gate Bridge
  const t1 = Math.round(vw * (small ? 0.16 : 0.13)) + farS, t2 = t1 + Math.round(vw * 0.26 * bs), top = horizon - Math.round(27 * bs) - (small ? 4 : 0), deck = horizon + (small ? -3 : 2);
  const sag = (x: number) => { const m = (t1 + t2) / 2 + 2, h = (t2 - t1) / 2; return Math.round(top + 2 + (deck - 3 - top - 2) * (1 - ((x - m) / h) ** 2)); };
  for (let x = t1 + 3; x <= t2 + 2; x++) {
    const y = sag(x);
    px(g, x, y, G.cable);
    if ((x - t1) % 3 === 0) for (let yy = y + 1; yy < deck; yy++) px(g, x, yy, G.hanger);
  }
  for (const [from, to, dir] of [[t1 + 2, t1 - Math.round(vw * 0.13 * bs), -1], [t2 + 3, t2 + Math.round(vw * 0.12 * bs), 1]] as const) {
    const n = Math.abs(to - from);
    for (let k = 0; k <= n; k++) {
      const x = from + dir * k, y = Math.round(top + 2 + (deck - 2 - top - 2) * (k / n) ** 1.3);
      px(g, x, y, G.cable);
      if (k % 3 === 0) for (let yy = y + 1; yy < deck; yy++) px(g, x, yy, G.hanger);
    }
  }
  box(g, t1 - Math.round(vw * 0.15 * bs), deck, t2 - t1 + Math.round(vw * 0.29 * bs), small ? 1 : 2, G.leg);
  box(g, t1 - Math.round(vw * 0.15 * bs), deck + (small ? 1 : 2), t2 - t1 + Math.round(vw * 0.29 * bs), 1, G.shade);
  for (const tx of [t1, t2]) {
    box(g, tx, top, small ? 1 : 2, deck + 8 - top, G.leg); box(g, tx + (small ? 3 : 4), top, small ? 1 : 2, deck + 8 - top, G.shade);
    for (const y of small ? [top, top + 5, top + 10] : [top, top + 7, top + 14, top + 21]) box(g, tx, y, small ? 4 : 6, small ? 1 : 2, y === top ? G.leg : G.shade);
    box(g, tx - 1, deck + 7, 8, 2, "#c9c2d6");
  }

  // downtown: background towers first, landmarks in front
  const base = horizon + 10;
  const stX = Math.max(Math.round(vw * 0.55), Math.min(vw - 50, vw - 38 + midS));   // the Salesforce Tower's left edge (small version)
  for (const s of segments(41, -midS - 40, vw - midS + 40, 6, 11, 1)) {
    const x = s.x + midS; if (x < vw * (small ? 0.52 : 0.44)) continue;
    const wall = mix(FAR_WALLS[s.i % FAR_WALLS.length], "#ffffff", 0.15);
    building(g, x, base, s.w, 14 + Math.floor(s.r * 21), s.r * 0.34, wall, mix(wall, "#8aa0c8", 0.25), mix(wall, "#8aa0c8", 0.35), mix(wall, "#8aa0c8", 0.3), lit * 0.4, s.i + 900);
  }
  if (small) {
    // other tall, shiny towers around the landmarks (kept clear of the buttons in the top corner)
    const GLASS: [number, number, number, 0 | 1 | 2 | 3][] = [[-46, 12, 34, 1], [-34, 10, 26, 0], [13, 12, 36, 2], [27, 10, 28, 0], [-58, 10, 22, 2]];
    GLASS.forEach(([dx, w, h, top], k) => { const x = stX + dx; if (x > 0 && x + w < vw) glassTower(g, x, base, w, h, top, k + 5, lit); });
    // a few more towers on the left, standing in front of the bridge so it only peeks between them
    const LEFT: [number, number, number, 0 | 1 | 2 | 3][] = [[0.02, 12, 24, 0], [0.13, 10, 30, 2], [0.24, 12, 22, 1], [0.35, 10, 28, 0]];
    LEFT.forEach(([fx, w, h, top], k) => { const x = Math.round(vw * fx) + midS + 8; if (x > -w && x < vw) glassTower(g, x, base, w, h, top, k + 11, lit); });
  }
  // Transamerica Pyramid, the cute version: a plump cream pyramid with a blush-pink shaded side,
  // little window dots, two rounded wings and a tiny glowing tip.
  const tp = small ? stX - 22 : Math.round(vw * 0.5) + midS, tpTop = horizon - 32;
  for (let y = tpTop; y < base; y++) {
    const k = y - tpTop, half = Math.max(0, Math.round(k * 0.19));
    box(g, tp - half, y, half + 1, 1, "#fbf5ec"); box(g, tp + 1, y, half, 1, "#efdcd8");
    if (k > 6 && k % 4 === 1) for (let x = tp - half + 2; x <= tp + half - 2; x += 2) px(g, x, y, x <= tp ? "#e3e3ef" : "#dccbcd");
  }
  for (const [wx, c] of [[tp - 7, "#fbf5ec"], [tp + 6, "#efdcd8"]] as const) { box(g, wx, horizon - 9, 2, 7, c); px(g, wx, horizon - 10, c); px(g, wx + 1, horizon - 10, c); }
  box(g, tp, tpTop - 4, 1, 4, "#e6d6d2");
  px(g, tp, tpTop - 5, lit > 0.3 ? LIT_WINDOW : "#f3a08f");
  // Salesforce Tower: a slim glass tower that swells gently toward its base and rounds off into a
  // smooth bullet-shaped crown (lit by LEDs at night). Perfectly symmetrical: even widths on one
  // center line, a darker rim on both sides.
  const stTop = horizon - 54, CROWN = 12, W0 = 9, W1 = 12, cx = (small ? stX : Math.round(vw * 0.6) + midS) + 6;
  const GLASS = { lit: "#e6edf5", rim: "#c8d3e1", mirror: "#f6f9fc", band: "#d6dfea", bandRim: "#bcc8d8", foot: "#a9b6c8" };
  for (let y = stTop; y < base; y++) {
    const k = y - stTop;
    const raw = k < CROWN ? W0 * Math.sqrt(1 - ((CROWN - k) / CROWN) ** 2 * 0.985) : W0 + ((k - CROWN) / (base - 1 - stTop - CROWN)) * (W1 - W0);
    const w = Math.max(2, 2 * Math.round(raw / 2)), left = cx - w / 2;
    const band = k > CROWN && k % 4 === 0, foot = y >= base - 2;
    for (let i = 0; i < w; i++) {
      const d = Math.min(i, w - 1 - i), mirror = false;
      px(g, left + i, y, foot ? GLASS.foot : mirror ? GLASS.mirror : d <= 1 ? (band ? GLASS.bandRim : GLASS.rim) : band ? GLASS.band : GLASS.lit);
    }
    if (k > 1 && k < CROWN + 22 && lit > 0.3 && k % 2 === 1) for (let m = 0; ; m++) {   // the crown's LED lights, mirrored
      const i1 = w / 2 - 1 - 2 * m, i2 = w / 2 + 2 * m; if (i1 < 1) break;
      px(g, left + i1, y, LIT_WINDOW); px(g, left + i2, y, LIT_WINDOW);
    }
  }
}

/* Soft little clouds: overlapping puffs, white on top, a pale blue underside, a flat base. */
const CLOUD_SHAPES: { w: number; h: number; puffs: [number, number, number][] }[] = [
  { w: 24, h: 9, puffs: [[6, 6, 4.2], [12, 4.6, 5], [18, 6, 4]] },
  { w: 32, h: 11, puffs: [[7, 7.5, 5], [14, 5.5, 6], [21, 6.5, 5.5], [27, 8, 4]] },
  { w: 18, h: 8, puffs: [[5, 5.5, 3.8], [10, 4.2, 4.2], [13.5, 4.5, 3.8]] },
  { w: 28, h: 10, puffs: [[6, 6.5, 4.6], [13, 5, 5.4], [20, 6, 5], [24, 7.5, 3.4]] },
];
function cloud(g: Grid, x: number, y: number, shape: number) {
  const { w, h, puffs } = CLOUD_SHAPES[shape % CLOUD_SHAPES.length], base = h - 1;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const hit = puffs.find(([cx, cy, r]) => (xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 <= r * r);
    if (!hit || yy > base) continue;
    const [cx, cy, r] = hit, under = yy >= base - 1 || (xx + 0.5 - cx) + (yy + 0.5 - cy) > r * 0.9;
    px(g, x + xx, y + yy, under ? "#e3eef9" : "#ffffff");
  }
}

/** cam: the town's camera offset in cells (negative = scrolled), tick: slow animation counter. */
/* Now and then a small flock of the city's wild green parrots (red heads) crosses the sky.
   Daytime and sunset only. One flock every ~6 minutes, each crossing takes about 2 minutes. */
const PARROT = { body: "#7cc47f", wing: "#5ea86a", head: "#e8806f" };
const FLOCK: [number, number][] = [[0, 0], [6, 2], [11, -2], [16, 3], [5, -5], [20, 0]];
function parrots(g: Grid, vw: number, horizon: number, tick: number) {
  const CYCLE = 300, FLIGHT = Math.ceil((vw + 70) / 2), cycle = Math.floor(tick / CYCLE), t = tick % CYCLE;
  if (t >= FLIGHT) return;
  const right = cycle % 2 === 0, n = 5 + (cycle % 3 === 1 ? 1 : 0);
  const baseY = Math.round(14 + hash(cycle, 61) * Math.max(10, horizon - 54));
  const lead = right ? -40 + 2 * t : vw + 40 - 2 * t;
  FLOCK.slice(0, n).forEach(([dx, dy], k) => {
    const x = lead + (right ? -dx : dx), y = baseY + dy + ((t + k) % 4 < 2 ? 0 : 1);
    const head = right ? x + 2 : x, tail = right ? x : x + 2;
    if ((t + k) % 2) { px(g, x, y, PARROT.wing); px(g, x + 2, y, PARROT.wing); px(g, x + 1, y + 1, PARROT.body); px(g, head, y + 1, PARROT.head); }   // wings up
    else { px(g, tail, y + 1, PARROT.wing); px(g, x + 1, y + 1, PARROT.body); px(g, head, y + 1, PARROT.head); }                                      // wings down
  });
}

export type Skyline = "city" | "sf";

/** lift (zero or negative, in cells) raises the whole backdrop with the town once the town's back
    edge is pinned under the tree line, like the camera tilting down toward the front of the map. */
export function drawBackdrop(vw: number, vh: number, phase: Phase, cam: { x: number; y: number }, tick: number, skyline: Skyline = "city", lift = 0, frame = tick * 6): Grid {
  const L = Math.max(0, Math.round(-lift));
  if (!L) return drawLayers(vw, vh, vh, phase, cam, tick, skyline, frame);
  const tall = drawLayers(vw, vh + L, vh, phase, { x: cam.x, y: cam.y + L }, tick, skyline, frame);
  const out = blank(vw, vh, null);
  for (let y = 0; y < vh; y++) out.cells[y] = tall.cells[y + L].slice();
  return out;
}

/** Sky and distant city for entry screens. The meadow starts just below the grid. */
export function drawEntrySkyline(vw: number, vh: number, phase: Phase, tick: number): Grid {
  const layoutHeight = Math.round((vh - 20) / HORIZON);
  return drawLayers(vw, vh, layoutHeight, phase, { x: 0, y: 0 }, tick, "sf", tick * 3, false);
}

/** vh: rows to draw, lh: the screen height the layout (horizon, sun, clouds) is measured against. */
function drawLayers(vw: number, vh: number, lh: number, phase: Phase, cam: { x: number; y: number }, tick: number, skyline: Skyline, frame: number, fillSky = true): Grid {
  const g = blank(vw, vh, null);
  const lit = PHASES[phase].lit;
  const horizon = Math.round(lh * HORIZON);
  const night = phase === "night";

  // 1. sky objects: furthest layer, never shifted by the camera
  if (night) {
    for (let y = 0; y < horizon - 8; y++) for (let x = 0; x < vw; x++) if (hash(x, y * 7 + 3) < 0.006 && (x + 3 * y + tick) % 17 !== 0) px(g, x, y, STAR);
    const mx = vw - 38, my = Math.round(lh * 0.2);
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const dx = x - 4, dy = y - 4; if (dx * dx + dy * dy <= 16 && !((x - 6) ** 2 + (y - 3) ** 2 <= 10)) px(g, mx + x, my + y, MOON); }
  } else {
    const sun: [number, number, string] = phase === "sunrise" ? [26, horizon - 30, "#ffd98a"] : phase === "afternoon" ? [vw - 44, Math.round(lh * 0.22), "#ffd98a"] : [vw - 52, Math.round(lh * 0.19), "#fff3c4"];
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const dx = x - 5, dy = y - 5; if (dx * dx + dy * dy <= 25) px(g, sun[0] + x, sun[1] + y, sun[2]); }
    // five clouds, each drifting at its own slow speed (frame is the animation clock, about 5 per second)
    [[10, 0.2, 0.22], [70, 0.255, 0.34], [130, 0.29, 0.18], [30, 0.23, 0.28], [180, 0.28, 0.26]].forEach(([cx0, fy, speed], k) => {
      const x = Math.floor((cx0 + frame * speed) % (vw + 80)) - 40, cy = Math.round(lh * fy);
      cloud(g, x, cy, k);
    });
    // A sparse upper layer, with smaller puffs above the existing clouds.
    [[vw * 0.2 + 40, 0.065, 0.12, 2], [vw * 0.7 + 40, 0.11, 0.16, 0], [vw * 0.42 + 40, 0.145, 0.1, 2]].forEach(([start, fy, speed, shape]) => {
      cloud(g, Math.floor((start + frame * speed) % (vw + 80)) - 40, Math.round(lh * fy), shape);
    });
    parrots(g, vw, horizon, tick);
  }

  // 2. far hills and a hazy skyline: sideways drift only, very small
  const farS = Math.round(cam.x * 0.06), midS = Math.round(cam.x * 0.12), treeS = Math.round(cam.x * 0.25);
  if (skyline === "sf") sanFrancisco(g, vw, horizon, farS, midS, lit, true);
  else {
  for (let x = 0; x < vw; x++) {
    const vx = x - farS;
    const top = horizon - 4 - Math.round(5 * Math.sin(vx * 0.031 + 1.2) + 3 * Math.sin(vx * 0.074 + 0.4));
    box(g, x, top, 1, horizon + 24 - top, mix("#b9cde6", SKY_DAY, 0.45));
  }
  for (const s of segments(11, -farS - 40, vw - farS + 40, 6, 12, 2)) {
    const hgt = 14 + Math.floor(s.r * 26);
    const wall = mix(FAR_WALLS[s.i % FAR_WALLS.length], SKY_DAY, 0.3);
    building(g, s.x + farS, horizon + 3, s.w, hgt, s.r, wall, mix(wall, "#8aa0c8", 0.25), mix(wall, "#8aa0c8", 0.35), mix(wall, "#8aa0c8", 0.3), lit * 0.25, s.i);
  }
  }
  // 3. nearer skyline (the old squarish buildings) and tree line
  for (const s of segments(23, -midS - 40, vw - midS + 40, 8, 16, 3)) {
    let hgt = 12 + Math.floor(hash(23, s.i + 99) * 26);
    if (skyline === "sf" && s.x + midS + s.w / 2 < vw * 0.42) hgt = Math.min(hgt, 7);   // keep the bay and the bridge in view
    const [wall, roof] = MID_WALLS[s.i % MID_WALLS.length];
    building(g, s.x + midS, horizon + 12, s.w, hgt, s.r, mix(wall, SKY_DAY, 0.12), mix(wall, "#7b6fa8", 0.22), roof, "#7f9fc4", lit * 0.5, s.i + 500);
  }
  for (const s of segments(37, -treeS - 40, vw - treeS + 40, 7, 13, 0)) {
    const r = 3 + Math.floor(s.r * 2.5), cx = s.x + treeS + Math.floor(s.w / 2), base = horizon + 20;
    const dark = s.i % 2 ? "#8ec384" : "#86bd82", light = s.i % 2 ? "#a9d59b" : "#a2cf98";
    const cy = base - r - 3;
    // Three rounded lobes give each little crown a softer, scalloped silhouette.
    for (let yy = -r; yy <= r; yy++) for (let xx = -r - 1; xx <= r + 1; xx++) {
      const top = xx * xx + (yy + 1) ** 2 <= (r - 0.5) ** 2;
      const sides = (Math.abs(xx) - 2) ** 2 + (yy - 1) ** 2 <= (r - 1) ** 2;
      if (top || sides) px(g, cx + xx, cy + yy, yy < 0 && xx < 2 ? light : dark);
    }
    box(g, cx, base - 3, 1, 3, "#a3876c");
    // Just a few fruit trees, with two tiny red berries tucked inside the leaves.
    if (s.i % 5 === 1) {
      px(g, cx - 2, cy, "#d96a66");
      px(g, cx + 1, cy + 2, "#d96a66");
    }
  }

  // 4. the ground: anchored to the town (world cell = screen cell - cam), the horizon stays put
  const meadowTop = horizon + 20, GROUND_TOP = 30;
  for (let y = meadowTop; y < vh; y++) {
    const d = y - cam.y - GROUND_TOP, band = d <= 0 ? 0 : Math.floor(Math.sqrt(d / 2.2));
    box(g, 0, y, vw, 1, band % 2 ? "#8cc47d" : "#94ca85");
  }
  const pondX = 80 + cam.x, pondY = 330 + cam.y;
  for (let yy = -6; yy <= 6; yy++) for (let xx = -16; xx <= 16; xx++) {
    const v = (xx * xx) / 256 + (yy * yy) / 36; if (v <= 1 && pondY + yy >= meadowTop) px(g, pondX + xx, pondY + yy, v > 0.82 ? "#a9dbe8" : "#7fc0d8");
  }
  if (pondY - 2 >= meadowTop) { px(g, pondX - 5, pondY - 2, "#d6f0f7"); px(g, pondX - 4, pondY - 2, "#d6f0f7"); px(g, pondX + 6, pondY + 1, "#d6f0f7"); }

  type Prop = { x: number; y: number; k: number; d: number };
  const props: Prop[] = [];
  const CW = 46, CH = 36;
  for (let gy = Math.floor((meadowTop - cam.y - GROUND_TOP - 20) / CH); gy <= Math.ceil((vh - cam.y - GROUND_TOP) / CH); gy++)
    for (let gx = Math.floor((-cam.x - 40) / CW); gx < Math.ceil((vw - cam.x + 40) / CW); gx++) {
      if (hash(gx, gy + 31) < 0.28) continue;
      const wx = gx * CW + Math.floor(hash(gx, gy + 5) * CW), wy = GROUND_TOP + 10 + gy * CH + Math.floor(hash(gx + 9, gy) * CH * 0.8);
      if (wy < GROUND_TOP + 10) continue;
      const y = wy + cam.y;
      if (y < meadowTop + 4 || y > vh + 2) continue;
      props.push({ x: wx + cam.x, y, k: Math.floor(hash(gx + 3, gy + 77) * 100), d: wy - GROUND_TOP });
    }
  props.sort((a, b) => a.y - b.y);
  for (const p of props) {
    const t = p.k % 10;
    // Full-size trees belong on the town slab, not in the surrounding meadow.
    if (t < 6) continue;
    if (t === 7 || t === 8) stamp(g, BUSH, p.x - 3, p.y - BUSH.h);
    else { for (let k = 0; k < 4; k++) stamp(g, k % 2 ? FLOWER_P : FLOWER_W, p.x + Math.floor(hash(p.k, k) * 14) - 7, p.y - Math.floor(hash(p.k + 1, k) * 6)); }
  }

  applyPhase(g, phase);

  // at night everything on the ground and skyline recedes a bit more (glow colors stay as they are)
  const sky = PHASES[phase].sky;
  if (night) {
    const cache = new Map<string, string>();
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      const c = g.cells[y][x]; if (!c || EMISSIVE.has(c)) continue;
      let o = cache.get(c); if (!o) { o = mix(c, sky, 0.22); cache.set(c, o); }
      g.cells[y][x] = o;
    }
  }

  // sky bands fill whatever is still empty (hard steps, deepest at the top)
  if (fillSky) {
    const deep = ({ sunrise: "#e59ab8", day: "#9ccfec", afternoon: "#f0c27c", night: "#161c44" } as Record<Phase, string>)[phase];
    const bands = 6, span = horizon + 28;
    for (let y = 0; y < vh; y++) {
      const k = Math.min(bands - 1, Math.floor((y / span) * bands));
      const c = mix(sky, deep, 0.75 * (1 - k / (bands - 1)));
      for (let x = 0; x < vw; x++) if (!g.cells[y][x]) g.cells[y][x] = c;
    }
  }
  return g;
}
