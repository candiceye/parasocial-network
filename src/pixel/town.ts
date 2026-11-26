/* Isometric pixel town (tile = 48 x 24 cells). Homes line the top row and the
   left column like the approved mockup; the map grows to fit up to 12 homes.
   Everything is stamped into one grid, then tinted for the time of day. */
import { blank, fillPoly, put, stamp, type Grid, type Pt } from "./grid";
import { mul, mix } from "./color";
import { character, type Look, type CharMood } from "./character";
import { applyPhase, PHASES } from "./phase";
import { ANGER, CONE, FLY_A, FLY_B, GROWL, LAMP, POOP, SHELTER, SIGN, STINK, TREE, BUSH, FLOWERS, SPARK_S } from "./props";
import { fromRows } from "./grid";
import type { Phase } from "../../shared/time";

export const HW = 24, HH = 12;
export const ARROW = [
  fromRows(["yyyyy", ".yyy.", "..y.."], { y: "#f6c25b" }, "arrow a"),
];

export interface TownMember {
  id: string;
  look: Look;
  slot: number;
  status: "in" | "bus";
  bars: number;
  tomatoed?: boolean;
  highlight?: boolean;   // your ward this week
}

export interface SlotPos { i: number; j: number; face: "i" | "j"; stand: [number, number] }

/** Slot k alternates: top row (facing down-left) then left column (facing down-right). */
export function slotPos(k: number): SlotPos {
  const n = Math.floor(k / 2);
  return k % 2 === 0
    ? { i: 2 + 2 * n, j: 0, face: "j", stand: [2 + 2 * n, 1] }
    : { i: 0, j: 3 + 2 * n, face: "i", stand: [1, 3 + 2 * n] };
}

export function mapSize(slotsUsed: number): number {
  const top = Math.ceil(slotsUsed / 2), col = Math.floor(slotsUsed / 2);
  return Math.max(7, 2 * top + 2, 2 * col + 3);
}

export interface TownLayout { N: number; W: number; H: number; OX: number; OY: number }
export function layout(members: TownMember[]): TownLayout {
  const maxSlot = members.reduce((m, x) => Math.max(m, x.slot), 0);
  const N = mapSize(maxSlot + 1);
  return { N, W: N * 48 + 16, H: 78 + N * 24 + 22, OX: N * 24 + 8, OY: 78 };
}

const WALLS: [string, string, string][] = [
  ["#f5bfa8", "#e3a08a", "#cf8a76"], ["#f7dc9a", "#e6c27a", "#cfa95f"], ["#b3dcc8", "#96c6af", "#7aae96"],
  ["#cfc0ee", "#b5a4dc", "#9c8bc6"], ["#a9cdee", "#8cb4dc", "#759cc6"], ["#f5b9cf", "#e29bb6", "#cc829e"],
  ["#d6e8a6", "#bcd28a", "#a2ba70"], ["#f3cfa2", "#e0b483", "#c99a68"], ["#bfe3e6", "#a0ccd0", "#85b4b8"],
  ["#e8c3e8", "#d2a6d2", "#ba8cba"], ["#f0e2b8", "#dcc999", "#c4b07e"], ["#c7d3f0", "#a9b8de", "#8f9fc8"],
];
const HEIGHTS = [40, 52, 46, 40, 52, 44, 48, 40, 46, 52, 42, 48];
const GROUND: Record<string, [string, string]> = {
  g: ["#addb96", "#a5d38e"], s: ["#efe6d6", "#e7ddcb"], r: ["#9692ab", "#9692ab"], d: ["#cfab82", "#c8a47b"], p: ["#e9dfcf", "#e1d6c4"],
};

function hash(a: number, b: number) { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export interface TownScene { grid: Grid; L: TownLayout; anchors: Record<string, { x: number; y: number }> }

export function drawTown(members: TownMember[], frame: number, phase: Phase): TownScene {
  const L = layout(members);
  const { N, W, H, OX, OY } = L;
  const P = (i: number, j: number): Pt => [OX + (i - j) * HW, OY + (i + j) * HH];
  const up = (p: Pt, h: number): Pt => [p[0], p[1] - h];
  const add = (p: Pt, dx: number, dy: number): Pt => [p[0] + dx, p[1] + dy];
  const center = (i: number, j: number) => P(i + 0.5, j + 0.5).map(Math.round) as Pt;
  const g = blank(W, H, null, true);
  const night = phase === "night";

  // which tiles are homes / lots / reserved
  const bySlot = new Map(members.map(m => [m.slot, m]));
  const homeTiles = new Map<string, TownMember>();
  for (const m of members) { const s = slotPos(m.slot); homeTiles.set(`${s.i},${s.j}`, m); }
  const fountain = Math.floor((N + 3) / 2);
  const busI = N - 2, busJ = 3;
  const tile = (i: number, j: number) => {
    const home = homeTiles.get(`${i},${j}`);
    if (home && home.status === "bus") return "d";
    if ((j === 1 && i >= 1) || (i === 1 && j >= 1)) return "s";
    if ((j === 2 && i >= 2) || (i === 2 && j >= 2)) return "r";
    if (Math.abs(i - fountain) + Math.abs(j - fountain) <= 1 && i > 2 && j > 2) return "p";
    return "g";
  };

  // sky
  if (night) {
    for (let k = 0; k < Math.round(W / 5); k++) { const x = Math.floor(hash(k, 3) * W), y = Math.floor(hash(k, 11) * 74); if ((k + Math.floor(frame / 6)) % 13 !== 0) put(g, x, y, "#fffbe6"); }
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const dx = x - 4, dy = y - 4; if (dx * dx + dy * dy <= 16 && !((x - 6) ** 2 + (y - 3) ** 2 <= 10)) put(g, W - 40 + x, 14 + y, "#fffbe6"); }
  } else {
    const sun: [number, number, string] = phase === "sunrise" ? [36, 52, "#ffd98a"] : phase === "afternoon" ? [W - 44, 34, "#ffd98a"] : [W - 60, 14, "#fff3c4"];
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const dx = x - 5, dy = y - 5; if (dx * dx + dy * dy <= 25) put(g, sun[0] + x, sun[1] + y, sun[2]); }
    const drift = Math.floor(frame / 10) % W;
    for (const [cx, cy, w] of [[40, 22, 22], [210, 12, 28], [300, 48, 16], [470, 30, 24], [640, 16, 20]]) {
      if (cx > W) continue;
      const x = ((cx + drift) % (W + 30)) - 30;
      for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < w; xx++) put(g, x + xx, cy + yy, "#ffffff");
      for (let xx = 4; xx < w - 5; xx++) { put(g, x + xx, cy - 1, "#ffffff"); put(g, x + xx, cy - 2, "#ffffff"); }
    }
  }

  // ground slab edges and tiles
  for (let i = 0; i < N; i++) fillPoly(g, [P(i, N), P(i + 1, N), add(P(i + 1, N), 0, 12), add(P(i, N), 0, 12)], "#c19a72");
  for (let j = 0; j < N; j++) fillPoly(g, [P(N, j), P(N, j + 1), add(P(N, j + 1), 0, 12), add(P(N, j), 0, 12)], "#a07c5c");
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = tile(i, j);
    fillPoly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], GROUND[k][(i + j) % 2]);
  }
  // lane dashes
  for (let i = 3; i < N; i++) { const c = center(i, 2); fillPoly(g, [add(c, -6, -3), add(c, -2, -3), add(c, 6, 1), add(c, 2, 1)], "#f3ecdc"); }
  for (let j = 3; j < N; j++) { const c = center(2, j); fillPoly(g, [add(c, -6, 1), add(c, 2, -3), add(c, 6, -3), add(c, -2, 1)], "#f3ecdc"); }

  // lamps (and their pools of light at night)
  const lamps: [number, number][] = [];
  for (let i = 3; i < N; i += 4) lamps.push([i, 1]);
  for (let j = 4; j < N; j += 4) lamps.push([1, j]);
  if (night) for (const [i, j] of lamps) { const c = center(i, j); fillPoly(g, [add(c, 10, -4), add(c, 22, 2), add(c, 10, 8), add(c, -2, 2)], "#ffd98a"); }

  // construction lots for bus-stop people
  for (const m of members) if (m.status === "bus") {
    const s = slotPos(m.slot), c = center(s.i, s.j);
    for (const [dx, dy] of [[-10, -4], [8, -2], [-2, 4]]) stamp(g, CONE, c[0] + dx, c[1] + dy, m.id);
  }
  // poop on the ground next to anyone at 3 bars
  for (const m of members) if (m.status === "in" && m.bars >= 3) {
    const [si, sj] = slotPos(m.slot).stand, c = center(si, sj);
    for (const [dx, dy] of [[-18, 2], [12, 5], [-6, 8]]) stamp(g, POOP, c[0] + dx, c[1] + dy - 4, m.id);
  }

  type Thing = { d: number; k: number; draw: () => void };
  const things: Thing[] = [];
  const litChance = PHASES[phase].lit;

  // buildings
  for (const m of members) {
    if (m.status !== "in") continue;
    const s = slotPos(m.slot);
    things.push({ d: s.i + s.j, k: 0, draw: () => building(m, s) });
  }
  function building(m: TownMember, s: SlotPos) {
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
    const facePoly = (origin: Pt, dir: "i" | "j", st: number, z: number, w: number, hgt: number): Pt[] => {
      const sy = dir === "j" ? 1 : -1, p = add(origin, st, (sy * st) / 2 - z);
      return [p, add(p, w, (sy * w) / 2), add(p, w, (sy * w) / 2 - hgt), add(p, 0, -hgt)];
    };
    let n = 0;
    for (const [origin, dir] of [[Lp, "j"], [B, "i"]] as const) {
      for (let z = 5; z + 12 < h; z += 14) {
        n++;
        if (dir === s.face && z < 14) continue;
        const lit = hash(m.slot * 31 + n, 7) < litChance;
        fillPoly(g, facePoly(origin, dir, 4, z, 12, 10), "#6a6488", who);
        fillPoly(g, facePoly(origin, dir, 6, z + 2, 8, 6), lit ? "#ffe9a3" : "#c8e6f2", who);
        fillPoly(g, facePoly(origin, dir, 10, z + 2, 0.01, 6), "#6a6488", who);
      }
    }
    const origin = s.face === "j" ? Lp : B;
    fillPoly(g, facePoly(origin, s.face, 6, 0, 8, 14), "#6a6488", who);
    fillPoly(g, facePoly(origin, s.face, 8, 0, 4, 12), "#9a7656", who);
    fillPoly(g, facePoly(origin, s.face, 2, 15, 16, 3), mix(walls[2], "#f3a08f", 0.6), who);
  }

  // trees, bushes, flowers on free grass
  const reserved = new Set<string>();
  for (let k = 0; k < 12; k++) { const s = slotPos(k); if (bySlot.has(k)) reserved.add(`${s.i},${s.j}`); }
  reserved.add(`${busI},${busJ}`); reserved.add(`${busI - 1},${busJ}`); reserved.add(`${busI - 2},${busJ}`);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (tile(i, j) !== "g" || reserved.has(`${i},${j}`)) continue;
    const edge = j === 0 || i === 0;
    const r = hash(i, j);
    const c = center(i, j);
    if (edge ? r < 0.85 : r < 0.22) things.push({ d: i + j, k: 1, draw: () => stamp(g, TREE, c[0] - 7, c[1] - 11) });
    else if (r < (edge ? 0.95 : 0.4)) things.push({ d: i + j, k: 1, draw: () => stamp(g, BUSH, c[0] - 3, c[1] - 2) });
    else if (r < 0.55) stamp(g, FLOWERS, c[0] - 2, c[1] - 1);
  }
  for (const [i, j] of lamps) things.push({ d: i + j + 0.3, k: 1, draw: () => { const c = center(i, j); stamp(g, LAMP, c[0] + 9, c[1] - 14); } });

  // fountain
  things.push({ d: fountain * 2, k: 1, draw: () => {
    const c = center(fountain, fountain);
    fillPoly(g, [add(c, 0, -8), add(c, 16, 0), add(c, 0, 8), add(c, -16, 0)], "#ddd6c8");
    fillPoly(g, [add(c, 0, -5), add(c, 10, 0), add(c, 0, 5), add(c, -10, 0)], "#93cde6");
    const jet = frame % 2 ? [[0, -2], [0, -3], [0, -4], [0, -5], [-1, -6], [1, -6], [-2, -4], [2, -4]] : [[0, -2], [0, -3], [0, -4], [0, -5], [0, -6], [-1, -7], [1, -7], [-2, -5], [2, -5]];
    jet.forEach(([dx, dy]) => put(g, c[0] + dx, c[1] + dy, "#e6f5fb"));
  } });

  // bus stop by the road
  const busC = center(busI, busJ);
  things.push({ d: busI + busJ - 0.2, k: 1, draw: () => { stamp(g, SHELTER, busC[0] - 10, busC[1] - 16); stamp(g, SIGN, busC[0] + 14, busC[1] - 12); } });

  // a little car driving along the top road
  const span = (N - 2.5) * 12, t = frame % Math.round(span), ci = N - 0.4 - t / 12;
  things.push({ d: ci + 2.5, k: 2, draw: () => {
    const a = P(ci - 0.3, 2.3), b = P(ci + 0.3, 2.3), cc = P(ci + 0.3, 2.7), d = P(ci - 0.3, 2.7), hgt = 6;
    fillPoly(g, [d, cc, up(cc, hgt), up(d, hgt)], "#7fa8d8");
    fillPoly(g, [cc, b, up(b, hgt), up(cc, hgt)], "#6a90c0");
    fillPoly(g, [up(a, hgt), up(b, hgt), up(cc, hgt), up(d, hgt)], "#9cc0ea");
    const c = P(ci, 2.5); fillPoly(g, [add(c, -8, -10), add(c, 0, -14), add(c, 8, -10), add(c, 0, -6)], night ? "#ffe9a3" : "#d4ebf7");
  } });

  // characters
  const anchors: TownScene["anchors"] = {};
  const waiting = members.filter(m => m.status === "bus").sort((a, b) => a.slot - b.slot);
  for (const m of members) {
    let ci: number, cj: number, d: number;
    if (m.status === "bus") {
      const q = waiting.indexOf(m);
      ci = busI - (q % 6) * 0.55; cj = busJ + 0.15 + Math.floor(q / 6) * 0.6; d = ci + cj + 0.2;
    } else {
      [ci, cj] = slotPos(m.slot).stand; d = ci + cj + 0.1;
    }
    const c = m.status === "bus" ? P(ci + 0.5, cj + 0.5).map(Math.round) as Pt : center(ci, cj);
    const mood: CharMood = m.status !== "in" || m.bars <= 0 ? "fresh" : m.bars === 1 ? "stinky" : m.bars === 2 ? "hungry" : "pooped";
    const ph = m.slot * 5;
    let dx = 0, dy = 0;
    if (mood === "pooped") { dx = [0, 1, 0, -1][frame % 4]; dy = frame % 2 ? -1 : 0; }
    else if (mood === "fresh" && (frame + ph) % 14 < 2) dy = -1;
    const blink = (frame + m.slot * 7) % 19 === 0;
    anchors[m.id] = { x: c[0], y: c[1] - 30 };
    things.push({ d, k: 3, draw: () => {
      const ch = character(m.look, { tomatoed: m.tomatoed, mood, frame, blink });
      stamp(g, ch, c[0] - 8 + dx, c[1] - 22 + dy, m.id, "c");
      if (m.highlight) stamp(g, ARROW[0], c[0] - 2, c[1] - 30 + (frame % 6 < 3 ? 0 : -1), m.id, "c");
      if (!m.tomatoed && mood === "fresh" && m.status === "in" && (frame + ph) % 24 < 3) stamp(g, SPARK_S, c[0] + 9, c[1] - 24, m.id, "c");
      if (mood !== "fresh") {
        const orbit = [[13, 0], [9, -6], [0, -8], [-9, -6], [-13, 0], [-9, 5], [0, 6], [9, 5]];
        const flies = mood === "stinky" ? [0, 4] : [0, 3, 5];
        flies.forEach((off, n) => { const [ox, oy] = orbit[(frame + off) % 8]; stamp(g, (frame + n) % 2 ? FLY_A : FLY_B, c[0] - 1 + ox, c[1] - 18 + oy, m.id, "c"); });
        [[-14, 0], [13, 3]].forEach(([sx, p2]) => { const rise = (frame + p2) % 6; stamp(g, STINK[(frame + p2) % 2], c[0] + sx, c[1] - 12 - rise, m.id, "c"); });
      }
      if (m.tomatoed || mood === "hungry" || mood === "pooped") stamp(g, GROWL[frame % 2], c[0] + 9, c[1] - 7, m.id, "c");
      if (mood === "pooped" && frame % 4 < 2) stamp(g, ANGER, c[0] + 8 + dx, c[1] - 28 + dy, m.id, "c");
    } });
  }

  things.sort((a, b) => a.d - b.d || a.k - b.k).forEach(t => t.draw());
  return { grid: applyPhase(g, phase), L, anchors };
}
