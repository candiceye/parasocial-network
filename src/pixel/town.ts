/* Isometric pixel town (tile = 48 x 24 cells). Homes line the top row and the
   left column like the approved mockup; the map grows to fit up to 14 homes.
   Everything is stamped into one grid, then tinted for the time of day. */
import { billboardGrid, WALL_SIGN_OWNER } from "./billboard";
import { blank, fillPoly, put, stamp, type Grid, type Pt } from "./grid";
import { mul, mix } from "./color";
import { character, overhead, stampOverhead, type Look } from "./character";
import { applyPhase, PHASES, CAR_LIGHT } from "./phase";
import { drawLocusts } from "./locust";
import { dogSprite, DOG_H, SIREN, WELFARE_TAP } from "./dog";
import { CONE, LAMP, POOP, SHELTER, SIGN, TALL_TREE, SHRUB, BUSH, FLOWERS, TOMATO } from "./props";
import { bodyEffects } from "./health-art";
import { drawLady, LADIES, LADY_HEIGHTS } from "./painted-lady";
import { drawShelter, moveInSign } from "./bus-stop";
import { appearance, type Health } from "../../shared/health";
import { fromRows } from "./grid";
import type { Phase } from "../../shared/time";

export const HW = 24, HH = 12;
// Half of the unused first tile, safely behind the first home at i = 2.
export const APEX_CUT = HH;
export const ARROW = [
  fromRows(["yyyyy", ".yyy.", "..y.."], { y: "#f6c25b" }, "arrow a"),
];

export interface TownMember {
  id: string;
  look: Look;
  slot: number;
  status: "in" | "bus";
  health: Health | null;   // null at the bus stop: no meters
  highlight?: boolean;   // your ward this week
  /** Stand here (tile coords) instead of at home, e.g. walking over to throw a tomato. */
  at?: [number, number];
  /** A tomato held at the side, or raised to throw. */
  carry?: "hand" | "up";
  /** One-frame walking bounce. */
  stepUp?: boolean;
}

/** Sidewalk route between two homes: along one row, around the corner, down the other.
    Stops a little short of the target so the thrower stands beside them. */
/** Sidewalk route from one home to just short of another, stepping out in
    front of anyone standing in the way so the walker never passes through them.
    The step-out stays on the sidewalk side of the car's lane. */
export function walkRoute(fromSlot: number, toSlot: number, others: number[] = []): [number, number][] {
  const a = slotPos(fromSlot).stand, b = slotPos(toSlot).stand;
  const pts: [number, number][] = fromSlot % 2 === toSlot % 2 ? [a, b] : [a, [1, 1], b];
  const [p, q] = [pts[pts.length - 2], pts[pts.length - 1]];
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), back = Math.min(0.75, len);
  pts[pts.length - 1] = len ? [q[0] - (q[0] - p[0]) / len * back, q[1] - (q[1] - p[1]) / len * back] : q;
  const stands = others.map(k => slotPos(k).stand);
  const out: [number, number][] = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const s0 = pts[k - 1], s1 = pts[k], L = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
    if (!L) continue;
    const dir: [number, number] = [(s1[0] - s0[0]) / L, (s1[1] - s0[1]) / L];
    // Out = toward the road: +j on the top row, +i on the left column.
    const behind: [number, number] = Math.abs(dir[0]) > Math.abs(dir[1]) ? [0, 1] : [1, 0];
    const along = (t: number, off = 0): [number, number] => [s0[0] + dir[0] * t + behind[0] * off, s0[1] + dir[1] * t + behind[1] * off];
    const hits = stands.map(o => ({ t: (o[0] - s0[0]) * dir[0] + (o[1] - s0[1]) * dir[1], o }))
      .filter(({ t, o }) => t > -0.3 && t < L + 0.3 && Math.hypot(...along(t).map((v, i) => v - o[i]) as [number, number]) < 0.3)
      .sort((x, y) => x.t - y.t);
    for (const { t } of hits) {
      const t0 = Math.max(0, t - 0.75), t1 = Math.min(L, t + 0.75);
      out.push(along(t0), along(Math.max(t0, t - 0.35), 0.6), along(Math.min(t1, t + 0.35), 0.6), along(t1));
    }
    out.push(s1);
  }
  return out.filter((pt, k) => !k || Math.hypot(pt[0] - out[k - 1][0], pt[1] - out[k - 1][1]) > 1e-6);
}
/** Length of a route in tiles. */
export const routeLength = (pts: [number, number][]) => pts.slice(1).reduce((sum, q, k) => sum + Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]), 0);
/** The point a fraction u (0 to 1) of the way along a route. */
export function alongRoute(pts: [number, number][], u: number): [number, number] {
  const segs = pts.slice(1).map((q, k) => Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]));
  let left = Math.max(0, Math.min(1, u)) * segs.reduce((x, y) => x + y, 0);
  for (let k = 0; k < segs.length; k++) {
    if (left <= segs[k] || k === segs.length - 1) { const t = segs[k] ? Math.min(1, left / segs[k]) : 1; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t]; }
    left -= segs[k];
  }
  return pts[pts.length - 1];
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
  // Preserve the established small-block footprint as the town grows.
  return Math.max(7, 2 * top + 2, 2 * col + 3);
}

export interface TownLayout { N: number; W: number; H: number; OX: number; OY: number }
export function layout(members: TownMember[]): TownLayout {
  const maxSlot = members.reduce((m, x) => Math.max(m, x.slot), 0);
  const N = mapSize(maxSlot + 1);
  return { N, W: N * 48 + 16, H: 110 + N * 24 + 22, OX: N * 24 + 8, OY: 110 };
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

/** The approved car follows the L road: -i from the right, then +j to the left.
    Positions are whole 1/12-tile units (2 horizontal cells, 1 vertical cell). */
export type CarHeading = "+i" | "-i" | "+j" | "-j";
export interface CarPose { a: number; b: number; heading: CarHeading; lift: number; brake: boolean; visible: boolean }
export const CAR_L = 12, CAR_W = 6;
export const CAR_GAP = 15;
// The car starts and ends just past the land edge, hidden by the clip in drawCar,
// so it seems to drive out of (and back into) the edge of the platform.
const CAR_MARGIN = CAR_L / 2 + 12, CAR_LANE = 30;   // + headlight reach, so the glow enters first too
export const carCycle = (N: number) => 2 * (N * 12 + CAR_MARGIN - CAR_LANE) + CAR_GAP;

export function carPose(frame: number, N: number): CarPose {
  const end = N * 12 + CAR_MARGIN, leg = end - CAR_LANE, cycle = carCycle(N);
  const f = ((Math.floor(frame) % cycle) + cycle) % cycle;
  const incoming = f < leg;
  return {
    a: incoming ? end - f : CAR_LANE,
    b: incoming ? CAR_LANE : CAR_LANE + Math.min(f - leg, leg),
    heading: incoming ? "-i" : "+j",
    lift: f < 2 * leg && f % 4 === 0 ? 1 : 0,
    brake: incoming && f >= leg - 3,
    visible: f < 2 * leg,
  };
}

const CAR = {
  body: ["#f9a493", "#e8806f", "#fcc3b6"],      // +j face, +i face, top (soft coral)
  cabin: ["#fbb0a1", "#ec8a79", "#fdcfc4"],
  glass: ["#cfe8f5", "#b4d6ea"],                  // side glass, slanted end glass
  tire: "#59537a", trim: "#6a6488", bumper: "#efe9f6", plate: "#ffffff",
  headDay: "#fff2a8", tailDay: "#ec5a68", brakeDay: "#ff7480",
};
const WHEEL = fromRows([".tt.", "tttt", "tttt", ".tt."], { t: CAR.tire }, "wheel");

export interface RoadBounds { aLo: number; aHi: number; bLo: number; bHi: number }

/** Light falling on one ground cell. The town blends it into whatever ground is still showing there
    once everything is drawn, so light never covers a person, a lamp post, a lane dash or other scenery. */
export interface GroundLight { x: number; y: number; was: string; light: string; strength: number }
// How strongly each approved car light pool shows: these land on the same colors as before on bare road.
const CAR_GLOW: Record<string, [string, number]> = {
  [CAR_LIGHT.pool]: [CAR_LIGHT.head, 0.33], [CAR_LIGHT.poolCore]: [CAR_LIGHT.head, 0.57], [CAR_LIGHT.tailGlow]: [CAR_LIGHT.tail, 0.3],
};
/** The warm light under a street lamp. */
const LAMP_GLOW = "#ffd98a";
const glowCache = new Map<string, string>();
/** One solid color for a lit cell: the ground's color moved toward the light's. */
function glowColor(ground: string, light: string, strength: number): string {
  const key = ground + light + strength;
  let out = glowCache.get(key);
  if (!out) { out = mix(ground, light, strength); glowCache.set(key, out); }
  return out;
}

/** Draw the car into the town grid. (ox, oy) is the town origin, same as P(i, j) uses. */
export function drawCar(g: Grid, ox: number, oy: number, pose: CarPose, night: boolean, road: RoadBounds, layer: "all" | "light" | "body" = "all", lights?: GroundLight[]) {
  if (!pose.visible) return;
  const along = pose.heading[1] === "i", fwd = pose.heading[0] === "+", lift = pose.lift;
  // car space: l along the length (0 rear .. CAR_L front), w across (the camera sees w = CAR_W), z up
  const world = (l: number, w: number): [number, number] => {
    const lo = (fwd ? l : CAR_L - l) - CAR_L / 2, wo = w - CAR_W / 2;
    return along ? [pose.a + lo, pose.b + wo] : [pose.a + wo, pose.b + lo];
  };
  const scr = (l: number, w: number, z: number, lf = lift): Pt => { const [a, b] = world(l, w); return [ox + 2 * (a - b), oy + a + b - z - lf]; };
  type V = [number, number, number];
  // Clip every face at the land edge (a, b < road.aHi, road.bHi) so the car appears at the platform edge.
  type W = [number, number, number];
  const clip = (pts: W[], k: 0 | 1, max: number): W[] => {
    const out: W[] = [];
    for (let n = 0; n < pts.length; n++) {
      const p = pts[n], q = pts[(n + 1) % pts.length], pin = p[k] <= max, qin = q[k] <= max;
      if (pin) out.push(p);
      if (pin !== qin) { const t = (max - p[k]) / (q[k] - p[k]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
    }
    return out;
  };
  const quad = (c: string, ...v: V[]) => {
    let w: W[] = v.map(([l, cw, z]) => { const [a, b] = world(l, cw); return [a, b, z + lift]; });
    w = clip(clip(w, 0, road.aHi), 1, road.bHi);
    if (w.length >= 3) fillPoly(g, w.map(([a, b, z]): Pt => [ox + 2 * (a - b), oy + a + b - z]), c, null);
  };
  const sideCol = (cols: string[]) => (along ? cols[0] : cols[1]);   // the +j face is the left one on screen
  const endCol = (cols: string[]) => (along ? cols[1] : cols[0]);
  const endL = fwd ? CAR_L : 0;                                       // the end the camera sees

  // Both road legs use the same approved light pools, rotated with the car.
  // Light reaches the grass too; the ground pass runs before solid scenery.
  if (night && layer !== "body") {
    const light = blank(g.w, g.h);
    const flat = (color: string, pts: [number, number][]) => fillPoly(light,
      pts.map(([l, w]) => scr(l, w, 0, 0)), color, null);
    flat(CAR_LIGHT.pool, [[12, 0], [23, -2], [23, 8], [12, 6]]);
    flat(CAR_LIGHT.poolCore, [[12, 1], [18, 0], [18, 6], [12, 5]]);
    flat(CAR_LIGHT.tailGlow, [[0, 1], [-4, 0], [-4, 6], [0, 5]]);
    for (let y = Math.max(0, Math.floor(oy + pose.a + pose.b - 32)); y < Math.min(g.h, oy + pose.a + pose.b + 32); y++) {
      for (let x = Math.max(0, Math.floor(ox + 2 * (pose.a - pose.b) - 64)); x < Math.min(g.w, ox + 2 * (pose.a - pose.b) + 64); x++) {
        const color = light.cells[y][x];
        if (!color) continue;
        const a = ((x + 0.5 - ox) / 2 + y + 0.5 - oy) / 2;
        const b = (y + 0.5 - oy - (x + 0.5 - ox) / 2) / 2;
        // Clip only at the outer land edge, never at the grass beside the lane.
        if (!(a >= 0 && a < road.aHi && b >= 0 && b < road.bHi)) continue;
        // The town asks for the light as a see-through layer; alone, the car paints its approved pools.
        if (!lights) put(g, x, y, color, null);
        else if (g.cells[y][x]) lights.push({ x, y, was: g.cells[y][x]!, light: CAR_GLOW[color][0], strength: CAR_GLOW[color][1] });
      }
    }
  }

  if (layer === "light") return;

  const box = (l0: number, l1: number, w0: number, w1: number, z0: number, z1: number, cols: string[]) => {
    quad(sideCol(cols), [l0, w1, z0], [l1, w1, z0], [l1, w1, z1], [l0, w1, z1]);
    const le = fwd ? l1 : l0;
    quad(endCol(cols), [le, w0, z0], [le, w1, z0], [le, w1, z1], [le, w0, z1]);
    quad(cols[2], [l0, w0, z1], [l1, w0, z1], [l1, w1, z1], [l0, w1, z1]);
  };

  // wheels sit under the body and do not bounce with it
  box(0, CAR_L, 0, CAR_W, 1, 7, CAR.body);
  for (const l of [3, 9]) { const [wa, wb] = world(l, CAR_W); if (wa > road.aHi - 1 || wb > road.bHi - 1) continue; const [x, y] = scr(l, CAR_W, 1.5, 0); stamp(g, WHEEL, Math.round(x) - 2, Math.round(y) - 2, null); }

  // lights and bumper on the end the camera sees
  const front = fwd;
  const lamp = front ? (night ? CAR_LIGHT.head : CAR.headDay) : night ? (pose.brake ? CAR_LIGHT.brake : CAR_LIGHT.tail) : pose.brake ? CAR.brakeDay : CAR.tailDay;
  quad(CAR.bumper, [endL, 0, 1], [endL, CAR_W, 1], [endL, CAR_W, 2.4], [endL, 0, 2.4]);
  quad(CAR.trim, [endL, 0.3, 2.4], [endL, CAR_W - 0.3, 2.4], [endL, CAR_W - 0.3, 6.6], [endL, 0.3, 6.6]);   // dark panel so the lights pop
  quad(CAR.plate, [endL, 2.7, 2.8], [endL, 3.3, 2.8], [endL, 3.3, 4.2], [endL, 2.7, 4.2]);
  for (const [w0, w1] of [[0.5, 2.4], [3.6, 5.5]]) quad(lamp, [endL, w0, 3.2], [endL, w1, 3.2], [endL, w1, 6], [endL, w0, 6]);
  // cabin: slanted ends, windows on the side and on the end
  const cb = 0.5, cw = 5.5, lb = front ? 9 : 3, lt = front ? 8 : 4;
  quad(sideCol(CAR.cabin), [3, cw, 7], [9, cw, 7], [8, cw, 12], [4, cw, 12]);
  quad(endCol(CAR.cabin), [lb, cb, 7], [lb, cw, 7], [lt, cw, 12], [lt, cb, 12]);
  quad(CAR.cabin[2], [4, cb, 12], [8, cb, 12], [8, cw, 12], [4, cw, 12]);
  quad(CAR.glass[0], [3.8, cw, 8], [5.7, cw, 8], [5.7, cw, 11], [4.3, cw, 11]);
  quad(CAR.glass[0], [6.3, cw, 8], [8.2, cw, 8], [7.7, cw, 11], [6.3, cw, 11]);
  const t = (k: number): [number, number] => [lb + (lt - lb) * k, 7 + 5 * k];
  quad(CAR.glass[1], [t(0.22)[0], 1, t(0.22)[1]], [t(0.22)[0], 5, t(0.22)[1]], [t(0.8)[0], 5, t(0.8)[1]], [t(0.8)[0], 1, t(0.8)[1]]);
}

export interface TownScene { grid: Grid; L: TownLayout; anchors: Record<string, { x: number; y: number; lift?: number }>; car: { x: number; y: number; pose: CarPose }; sign: { x: number; y: number; w: number; h: number; board: Grid; hostId: string } | null }

export function drawTown(members: TownMember[], frame: number, phase: Phase, billboard: string | null = "YOUR TOWN YOUR WORDS", style: "tower" | "lady" = "lady", extras: { busStop?: "v1" | "v2"; locusts?: { ids: string[]; step?: number }; /** Caretakers the welfare dogs are visiting. */ welfare?: string[] } = { busStop: "v2" }): TownScene {
  const L = layout(members);
  const { N, W, H, OX, OY } = L;
  const P = (i: number, j: number): Pt => [OX + (i - j) * HW, OY + (i + j) * HH];
  const up = (p: Pt, h: number): Pt => [p[0], p[1] - h];
  const add = (p: Pt, dx: number, dy: number): Pt => [p[0] + dx, p[1] + dy];
  const center = (i: number, j: number) => P(i + 0.5, j + 0.5).map(Math.round) as Pt;
  const g = blank(W, H, null, true);
  const night = phase === "night";
  const v2 = (extras.busStop ?? "v2") === "v2";

  // which tiles are homes / lots / reserved
  const bySlot = new Map(members.map(m => [m.slot, m]));
  const homeTiles = new Map<string, TownMember>();
  for (const m of members) { const s = slotPos(m.slot); homeTiles.set(`${s.i},${s.j}`, m); }
  const fountain = Math.max(5, Math.floor((N + 1) / 2));
  const fountainI = fountain, fountainJ = fountain;
  const busI = N - 2, busJ = 3;
  const tile = (i: number, j: number) => {
    const home = homeTiles.get(`${i},${j}`);
    if (home && home.status === "bus") return "d";
    if ((j === 1 && i >= 1) || (i === 1 && j >= 1)) return "s";
    if ((j === 2 && i >= 2) || (i === 2 && j >= 2)) return "r";
    if (Math.max(Math.abs(i - fountainI), Math.abs(j - fountainJ)) <= 1 && i > 2 && j > 2) return "p";
    return "g";
  };

  // (stars, sun, moon and clouds are drawn by the backdrop, the furthest back layer)

  // ground slab edges and tiles
  for (let i = 0; i < N; i++) fillPoly(g, [P(i, N), P(i + 1, N), add(P(i + 1, N), 0, 12), add(P(i, N), 0, 12)], "#c19a72");
  for (let j = 0; j < N; j++) fillPoly(g, [P(N, j), P(N, j + 1), add(P(N, j + 1), 0, 12), add(P(N, j), 0, 12)], "#a07c5c");
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = tile(i, j);
    fillPoly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], GROUND[k][(i + j) % 2]);
  }
  // Trim only ground, before homes and residents are drawn.
  for (let y = OY; y < OY + APEX_CUT; y++) g.cells[y].fill(null);

  // lane dashes
  for (let i = 3; i < N; i++) { const c = center(i, 2); fillPoly(g, [add(c, -6, -3), add(c, -2, -3), add(c, 6, 1), add(c, 2, 1)], "#f3ecdc"); }
  for (let j = 3; j < N; j++) { const c = center(2, j); fillPoly(g, [add(c, -6, 1), add(c, 2, -3), add(c, 6, -3), add(c, -2, 1)], "#f3ecdc"); }

  // lamps (their light at night is added with the other ground lights, further down)
  const lamps: [number, number][] = [];
  for (let i = 3; i < N; i += 4) lamps.push([i, 1]);
  for (let j = 4; j < N; j += 4) lamps.push([1, j]);

  // Welfare dogs sit around a caretaker who can afford to help their ward but has not:
  // one on each side facing in, one at the curb. Their sirens take turns, slowly.
  const dogs: { c: Pt; d: number; n: number; left: boolean; lit: "red" | "blue"; owner: string }[] = [];
  for (const id of extras.welfare ?? []) {
    const m = members.find(x => x.id === id && x.status === "in" && !x.at);
    if (!m) continue;
    const s = slotPos(m.slot), [si, sj] = s.stand;
    const spots: [number, number, boolean][] = s.face === "j"
      ? [[si + 0.95, sj - 0.05, true], [si - 0.5, sj + 0.45, false], [si + 0.75, sj + 0.6, true]]
      : [[si - 0.05, sj + 0.95, false], [si + 0.45, sj - 0.5, true], [si + 0.6, sj + 0.75, false]];
    spots.forEach(([ci, cj, left], n) => dogs.push({ c: center(ci, cj), d: ci + cj + 0.12, n, left, lit: (Math.floor(frame / 3) + n) % 2 === 0 ? "red" : "blue", owner: WELFARE_TAP + id }));
  }
  // construction lots for bus-stop people
  const moveIns: { d: number; draw: () => void }[] = [];
  for (const m of members) if (m.status === "bus") {
    const s = slotPos(m.slot), c = center(s.i, s.j);
    if (v2) {
      for (const [dx, dy] of [[-14, 2], [12, 4]]) stamp(g, CONE, c[0] + dx, c[1] + dy, m.id);
      const sign = moveInSign(s.face);
      moveIns.push({ d: s.i + s.j + 0.5, draw: () => stamp(g, sign, c[0] - Math.floor(sign.w / 2), c[1] - sign.h + 4, m.id) });
    } else for (const [dx, dy] of [[-10, -4], [8, -2], [-2, 4]]) stamp(g, CONE, c[0] + dx, c[1] + dy, m.id);
  }
  // poop on the ground next to anyone at Clean 0
  for (const m of members) if (m.status === "in" && appearance(m.health).dirt === "poop") {
    const [si, sj] = slotPos(m.slot).stand, c = center(si, sj);
    for (const [dx, dy] of [[-18, 2], [12, 5], [-6, 8]]) stamp(g, POOP, c[0] + dx, c[1] + dy - 4, m.id);
  }

  type Thing = { d: number; k: number; draw: () => void };
  const things: Thing[] = moveIns.map(t => ({ ...t, k: 1 }));
  const litChance = PHASES[phase].lit;

  // Expanded towns get the park billboard on the strip of grass between the
  // left road and the fountain plaza, so the plaza itself stays clear.
  const signHost = members.filter(m => m.status === "in").sort((a, b) => a.slot - b.slot)[0];
  let wallSign: { x: number; y: number; board: Grid } | null = null;
  if (billboard !== null && N > mapSize(4) && signHost) {
    // Along the left road: the right-hand strip is where the bus stop sits.
    const board = billboardGrid(billboard, "j");
    const foot = P(fountainI - 1.5, fountainJ + 0.5);
    wallSign = { x: Math.round(foot[0] - board.w / 2), y: Math.round(foot[1] - board.h + 1 + board.w / 4), board };
    const sign = wallSign;
    things.push({ d: fountainI + fountainJ - 1.5, k: 1, draw: () => stamp(g, sign.board, sign.x, sign.y, WALL_SIGN_OWNER) });
  }

  // buildings
  for (const m of members) {
    if (m.status !== "in") continue;
    const s = slotPos(m.slot);
    things.push({ d: s.i + s.j, k: 0, draw: () => building(m, s) });
  }
  function building(m: TownMember, s: SlotPos) {
    const a = 1 / 12, h = HEIGHTS[m.slot % HEIGHTS.length], walls = WALLS[m.slot % WALLS.length], who = m.id;
    const T = P(s.i + a, s.j + a), Rr = P(s.i + 1 - a, s.j + a), B = P(s.i + 1 - a, s.j + 1 - a), Lp = P(s.i + a, s.j + 1 - a);
    if (style === "lady") {
      drawLady({ g, T, Rr, B, Lp, face: s.face, h: LADY_HEIGHTS[m.slot % LADY_HEIGHTS.length], pal: LADIES[m.slot % LADIES.length], who, lit: n => hash(m.slot * 31 + n, 7) < litChance });
      return;
    }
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
  const reserved = new Set<string>(["0,0", "0,1", "1,0", "1,1"]);
  for (let k = 0; k < 14; k++) { const s = slotPos(k); if (bySlot.has(k)) reserved.add(`${s.i},${s.j}`); }
  reserved.add(`${busI},${busJ}`); reserved.add(`${busI - 1},${busJ}`); reserved.add(`${busI - 2},${busJ}`);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (i + j === 0 || tile(i, j) !== "g" || reserved.has(`${i},${j}`)) continue;
    const edge = j === 0 || i === 0, front = i === N - 1 || j === N - 1;
    const r = hash(i, j);
    const c = center(i, j);
    // Keep the park billboard visible behind nearby foliage.
    const clear = (up: number, half: number) => !(wallSign && c[0] + half >= wallSign.x && c[0] - half < wallSign.x + wallSign.board.w &&
        c[1] + 8 >= wallSign.y && c[1] - up < wallSign.y + wallSign.board.h);
    if (!clear(18, 10)) continue;
    // Tall trees frame the front edges and dot the park; small ones became bushes.
    const tall = front ? r < 0.55 : !edge && r < 0.07;
    if (tall && clear(28, 10)) things.push({ d: i + j, k: 1, draw: () => stamp(g, TALL_TREE, c[0] - 9, c[1] - 27) });
    else if (edge ? r < 0.85 : r < 0.24) things.push({ d: i + j, k: 1, draw: () => stamp(g, SHRUB, c[0] - 6, c[1] - 5) });
    else if (r < (edge ? 0.95 : 0.4)) things.push({ d: i + j, k: 1, draw: () => stamp(g, BUSH, c[0] - 3, c[1] - 2) });
    else if (r < 0.55) stamp(g, FLOWERS, c[0] - 2, c[1] - 1);
  }
  for (const [i, j] of lamps) things.push({ d: i + j + 0.3, k: 1, draw: () => { const c = center(i, j); stamp(g, LAMP, c[0] + 9, c[1] - 14); } });

  // Raised stone basin and a smaller spilling bowl, all on the existing plaza.
  things.push({ d: fountainI + fountainJ, k: 1, draw: () => {
    const c = center(fountainI, fountainJ);
    const diamond = (rx: number, ry: number, z: number, color: string) =>
      fillPoly(g, [add(c, 0, -ry - z), add(c, rx, -z), add(c, 0, ry - z), add(c, -rx, -z)], color);
    const basin = (rx: number, ry: number, bottom: number, top: number) => {
      fillPoly(g, [add(c, -rx, -top), add(c, 0, ry - top), add(c, 0, ry - bottom), add(c, -rx, -bottom)], "#c4b8cb");
      fillPoly(g, [add(c, 0, ry - top), add(c, rx, -top), add(c, rx, -bottom), add(c, 0, ry - bottom)], "#a99bb8");
      diamond(rx, ry, top, "#f2e5df");
    };
    basin(18, 9, 0, 6);
    diamond(14, 7, 6, "#78b9d0");
    diamond(11, 5, 6, "#a9deea");
    // Solid little ripples, with alternating sparkle cells.
    for (const [dx, dy] of [[-8, -5], [-7, -5], [6, -4], [7, -4], [-2, -2], [-1, -2]])
      put(g, c[0] + dx, c[1] + dy, "#d9f2f2");
    fillPoly(g, [add(c, -3, -6), add(c, 0, -4), add(c, 0, -14), add(c, -3, -16)], "#ddd0dc");
    fillPoly(g, [add(c, 0, -4), add(c, 3, -6), add(c, 3, -16), add(c, 0, -14)], "#b8abc5");
    basin(8, 4, 13, 16);
    diamond(6, 3, 16, "#8acbdc");
    // Water falls down the two visible faces of the upper bowl.
    for (const [dx, dy, len] of [[-5, -14, 6], [4, -14, 5]])
      for (let y = 0; y < len; y++) put(g, c[0] + dx, c[1] + dy + y, y % 3 === frame % 3 ? "#e2f5f5" : "#9edbe8");
    const jet = frame % 2
      ? [[0, -17], [0, -18], [0, -19], [0, -20], [-1, -21], [1, -21], [-3, -19], [3, -19]]
      : [[0, -17], [0, -18], [0, -19], [0, -20], [0, -21], [-1, -22], [1, -22], [-3, -20], [3, -20]];
    jet.forEach(([dx, dy]) => put(g, c[0] + dx, c[1] + dy, "#e2f5f5"));
  } });

  // Two small inward-facing benches on the square plaza's front tiles.
  // Bench space follows the 2:1 town axes; mirrored sides face the water.
  for (const [side, back] of [[-1, 0], [1, 0]] as const) things.push({ d: fountainI + fountainJ + (back ? -1 : 1), k: 1, draw: () => {
    const c = back ? center(fountainI - (side === -1 ? 1 : 0), fountainJ - (side === 1 ? 1 : 0)) : center(fountainI + (side === 1 ? 1 : 0), fountainJ + (side === -1 ? 1 : 0));
    const point = (l: number, w: number, z: number): Pt => [c[0] + side * 2 * (w - l), c[1] + l + w - z];
    const box = (l0: number, l1: number, w0: number, w1: number, z0: number, z1: number, colors: string[]) => {
      fillPoly(g, [point(l0, w1, z0), point(l1, w1, z0), point(l1, w1, z1), point(l0, w1, z1)], colors[0]);
      fillPoly(g, [point(l1, w0, z0), point(l1, w1, z0), point(l1, w1, z1), point(l1, w0, z1)], colors[1]);
      fillPoly(g, [point(l0, w0, z1), point(l1, w0, z1), point(l1, w1, z1), point(l0, w1, z1)], colors[2]);
    };
    const red = ["#ce6876", "#b65369", "#f29498"];
    const legs = ["#9b7d96", "#816b89", "#b697ac"];
    for (const l of [-3, 2]) for (const w of [-1, 1]) box(l, l + 1, w, w + 1, 0, 4, legs);
    box(-4, 4, -2, 2, 4, 5, red);
    // A narrow highlight separates seat boards without a dark outline.
    // Back-arm benches mirror the backrest to their far side, so every bench faces the fountain.
    const rb = back ? -2 : 1, hl = back ? -1 : 0;
    fillPoly(g, [point(-4, hl, 5), point(4, hl, 5), point(4, hl + 1, 5), point(-4, hl + 1, 5)], "#e67e89");
    for (const l of [-3, 2]) box(l, l + 1, rb, rb + 1, 5, 10, legs);
    box(-4, 4, rb, rb + 1, 6, 8, red);
    box(-4, 4, rb, rb + 1, 9, 11, red);
  } });

  // The shelter sits on the near grass, in front of both road legs. Keep its
  // opaque cells as a car occluder: a single depth point for the whole roof
  // otherwise lets an incoming car overwrite its near end.
  const busC = center(busI, busJ);
  const busX = busC[0] - 32, busY = busC[1] - 40;
  const busArt = blank(80, 60);
  if (v2) {
    const A = busI * 12, B = busJ * 12;
    drawShelter(busArt, OX - busX, OY - busY, A - 2, B + 1);
    const pole = P((A + 15) / 12, (B + 2) / 12);
    stamp(busArt, SIGN, Math.round(pole[0]) - 2 - busX, Math.round(pole[1]) - 10 - busY);
  } else {
    stamp(busArt, SHELTER, busC[0] + 3 - busX, busC[1] - 16 - busY);
    stamp(busArt, SIGN, busC[0] + 27 - busX, busC[1] - 12 - busY);
  }
  const busCells: Pt[] = [];
  for (let y = 0; y < busArt.h; y++) for (let x = 0; x < busArt.w; x++) {
    if (busArt.cells[y][x]) busCells.push([busX + x, busY + y]);
  }
  things.push({ d: busI + busJ - 0.2, k: 1, draw: () => stamp(g, busArt, busX, busY, null) });

  // a little car entering right, turning at the L, then leaving left
  const pose = carPose(frame, N);
  const carAt = P(pose.a / 12, pose.b / 12);
  const road = { aLo: 24, aHi: N * 12, bLo: 24, bHi: N * 12 };
  // Light on the ground at night: street lamps, each siren's glow, then the car's lamps.
  // All of it is see-through (see GroundLight), brighter in the middle and fainter at the rim.
  const lights: GroundLight[] = [];
  const glow = (cx: number, cy: number, half: number, light: string, near: number, far: number) => {
    for (let t = -half; t <= half; t++) for (let x = -2 * (half - Math.abs(t)); x < 2 * (half - Math.abs(t)); x++) {
      const was = g.cells[cy + t]?.[cx + x];
      if (was) lights.push({ x: cx + x, y: cy + t, was, light, strength: Math.abs(x) + 2 * Math.abs(t) <= half ? near : far });
    }
  };
  if (night) {
    for (const [i, j] of lamps) { const c = center(i, j); glow(c[0] + 10, c[1] + 2, 6, LAMP_GLOW, 0.62, 0.34); }
    // One small, even light at each dog's feet, small enough that neighbouring dogs' lights never touch.
    for (const dog of dogs) glow(dog.c[0], dog.c[1] + 2, 6, dog.lit === "red" ? SIREN.red : SIREN.blue, 0.36, 0.36);
  }
  drawCar(g, OX, OY, pose, night, road, "light", lights);
  if (pose.visible) things.push({ d: (pose.a + pose.b) / 12 + 0.05, k: 2, draw: () => {
    // Preserve foreground cells and tap targets, including waiting residents.
    const covered = busCells.map(([x, y]) => ({ x, y, color: g.cells[y][x], owner: g.own![y][x], layer: g.lay![y][x] }));
    drawCar(g, OX, OY, pose, night, road, "body");
    for (const { x, y, color, owner, layer } of covered) {
      g.cells[y][x] = color; g.own![y][x] = owner; g.lay![y][x] = layer;
    }
  } });

  // characters
  const anchors: TownScene["anchors"] = {};
  const overSign: (() => void)[] = [];
  const waiting = members.filter(m => m.status === "bus").sort((a, b) => a.slot - b.slot);
  for (const m of members) {
    let ci: number, cj: number, d: number;
    if (m.status === "bus") {
      const q = waiting.indexOf(m);
      if (v2) { ci = busI - 0.05 - (q % 6) * 0.85; cj = busJ + 0.3 + Math.floor(q / 6) * 0.75; }
      else { ci = busI - (q % 6) * 0.55; cj = busJ + 0.15 + Math.floor(q / 6) * 0.6; }
      d = ci + cj + 0.2;
    } else if (m.at) {
      [ci, cj] = m.at; d = ci + cj + 0.15;
    } else {
      [ci, cj] = slotPos(m.slot).stand; d = ci + cj + 0.1;
    }
    const c = m.status === "bus" ? P(ci + 0.5, cj + 0.5).map(Math.round) as Pt : center(ci, cj);
    const app = appearance(m.status === "in" ? m.health : null);
    const ph = m.slot * 5;
    const content = (app.dirt === "none" || app.dirt === "sparkle") && app.face !== "flat" && app.face !== "frown";
    const dy = m.at ? (m.stepUp ? -1 : 0) : content && (frame + ph) % 14 < 2 ? -1 : 0;
    const blink = (frame + m.slot * 7) % 19 === 0;
    // The name label sits at the anchor. A tall dunce cone pushes it up.
    anchors[m.id] = { x: c[0], y: c[1] - 30, lift: Math.max(0, (overhead(m.look)?.h ?? 0) - 6) };
    const drawResident = () => {
      const ch = character(m.look, { tomatoed: app.splat, face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", blink });
      stamp(g, ch, c[0] - 8, c[1] - 22 + dy, m.id, "c");
      const lift = stampOverhead(g, m.look, c[0] - 8, c[1] - 22 + dy, m.id, "c");
      if (m.highlight) stamp(g, ARROW[0], c[0] - 2, c[1] - 30 - lift + (frame % 6 < 3 ? 0 : -1), m.id, "c");
      bodyEffects((sprite, x, y) => stamp(g, sprite, x, y, m.id, "c"), app, c[0], c[1], frame, ph);
      if (m.carry === "hand") stamp(g, TOMATO, c[0] + 5, c[1] - 10 + dy, m.id, "c");
      if (m.carry === "up") stamp(g, TOMATO, c[0] + 8, c[1] - 24, m.id, "c");
    };
    things.push({ d, k: 3, draw: drawResident });
    // A long message makes a tall billboard; residents behind it stay visible on top.
    if (wallSign && c[0] + 10 >= wallSign.x && c[0] - 10 < wallSign.x + wallSign.board.w && c[1] + 4 >= wallSign.y && c[1] - 32 < wallSign.y + wallSign.board.h)
      overSign.push(drawResident);
  }

  for (const dog of dogs) things.push({ d: dog.d, k: 3, draw: () =>
    stamp(g, dogSprite(dog.n, dog.lit, dog.left), dog.c[0] - 8, dog.c[1] + 3 - DOG_H + ((frame + dog.n * 3) % 9 < 1 ? -1 : 0), dog.owner, "c") });

  things.sort((a, b) => a.d - b.d || a.k - b.k).forEach(t => t.draw());
  overSign.forEach(draw => draw());
  // Preserve only still-visible sign cells, so night lighting never paints over
  // a resident, the bus shelter, the fountain, or a passing car.
  const signLight: [number, number, string][] = [];
  if (night && wallSign) for (let y = 0; y < wallSign.board.h; y++) for (let x = 0; x < wallSign.board.w; x++) {
    const color = wallSign.board.cells[y][x];
    if (color && g.own?.[wallSign.y + y]?.[wallSign.x + x] === WALL_SIGN_OWNER)
      signLight.push([wallSign.x + x, wallSign.y + y, PHASES.night.chars(color)]);
  }
  // Today's locusts sit on top of everything on their block, and take the time of day's tint with it.
  if (extras.locusts?.ids.length) {
    const hit = new Set(extras.locusts.ids);
    drawLocusts(g, members.filter(m => m.status === "in" && hit.has(m.id) && anchors[m.id]).map(m => ({ x: anchors[m.id].x, y: anchors[m.id].y, slot: m.slot })), extras.locusts.step);
  }
  // Only ground that nothing was drawn over since still takes the light.
  const lit = lights.filter(c => g.cells[c.y][c.x] === c.was);
  const tinted = applyPhase(g, phase);
  for (const c of lit) tinted.cells[c.y][c.x] = glowColor(tinted.cells[c.y][c.x]!, c.light, c.strength);
  for (const [x, y, color] of signLight) put(tinted, x, y, color);
  return { grid: tinted, L, anchors, car: { x: carAt[0], y: carAt[1], pose }, sign: wallSign ? { x: wallSign.x, y: wallSign.y, w: wallSign.board.w, h: wallSign.board.h, board: wallSign.board, hostId: "" } : null };
}
