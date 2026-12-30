/* Rearranging a home: what can be picked up, where it fits, and where a drag or a turn puts it.
   Things move in twelfths of a floor tile, which is two cells across and one down, so every drawing
   lands on whole cells. Things on the floor cannot stand in each other or on the resident; rugs lie
   under everything; things on a wall slide along either wall but keep off the windows and the door. */
import { kindOf, slotOf, type Furniture, type HomeLayout, type Spot } from "../../shared/furniture";
import { hangs, hasSpot, placed, RESIDENT, TILES, TILE_H, TILE_W, WALL_TAKEN, type Rect } from "./room";
import type { Grid } from "./grid";

const STEP = 12, E = 1e-6;
const flat = (id: Furniture) => slotOf(id) === "rug";
const tidy = (v: number) => Math.round(v * 1e4) / 1e4;
const overlap = (a: Rect, b: Rect) => a[0] < b[1] - E && b[0] < a[1] - E && a[2] < b[3] - E && b[2] < a[3] - E;
/** A hanging thing's wall, and the stretch of it that the thing takes. */
function onWall([i0, i1, j0, j1]: Rect): { left: boolean; from: number; to: number } {
  const left = j1 - j0 > i1 - i0;
  return left ? { left, from: j0, to: j1 } : { left, from: i0, to: i1 };
}

/** Everything in the room that can be picked up by itself. The mattress every home starts with moves as the bed.
    The black cat stays on the bed, the maltipoo on the sofa when there is one, and the grey cat in the window. */
export function pieces(own: readonly Furniture[]): Furniture[] {
  const sofa = own.some(id => slotOf(id) === "sofa");
  return [...new Set<Furniture>(["bed", ...own])].filter(id => hasSpot(id) && kindOf(id) !== "wall" && kindOf(id) !== "floor"
    && id !== "cat_black" && id !== "cat_grey" && !(id === "dog_maltipoo" && sofa));
}

/** Whether a thing fits where the layout has it. */
export function fits(id: Furniture, layout: HomeLayout, own: readonly Furniture[]): boolean {
  const rect = placed(id, layout[id]).rect, [i0, i1, j0, j1] = rect;
  if (i0 < -E || j0 < -E || i1 > TILES + E || j1 > TILES + E) return false;
  const others = pieces(own).filter(o => o !== id);
  if (hangs(id)) {
    const me = onWall(rect);
    if ((me.left ? i0 : j0) > E) return false;
    const hits = (from: number, to: number) => me.from < to - E && from < me.to - E;
    if (WALL_TAKEN[me.left ? "left" : "right"].some(([a, b]) => hits(a, b))) return false;
    return !others.some(o => { if (!hangs(o)) return false; const it = onWall(placed(o, layout[o]).rect); return it.left === me.left && hits(it.from, it.to); });
  }
  if (flat(id)) return true;
  if (overlap(rect, RESIDENT)) return false;
  return !others.some(o => !hangs(o) && !flat(o) && overlap(rect, placed(o, layout[o]).rect));
}

/** The nearest place a thing can be set down with its back corner at about (i, j), facing the given way:
    inside the room, and a whole number of steps from where it came. */
function snap(id: Furniture, turn: boolean, i: number, j: number): Spot {
  const [bi, b1, bj, b3] = placed(id, { turn }).rect;
  const near = (v: number, b: number, w: number) => {
    const lo = Math.ceil(-b * STEP - E), hi = Math.floor((TILES - w - b) * STEP + E);
    return tidy(b + Math.min(hi, Math.max(lo, Math.round((v - b) * STEP))) / STEP);
  };
  return { at: [near(i, bi, b1 - bi), near(j, bj, b3 - bj)], turn };
}

/** Where a thing ends up when it is dragged `dx` cells across and `dy` cells down from where it was.
    Things on a wall slide along it, and go round the corner onto the other wall. */
export function dragged(id: Furniture, from: Spot | undefined, dx: number, dy: number): Spot {
  const start = placed(id, from), [i0, , j0] = start.rect;
  if (!hangs(id)) return snap(id, start.flip, i0 + (dx / TILE_W + dy / TILE_H) / 2, j0 + (dy / TILE_H - dx / TILE_W) / 2);
  // Along the walls, measured in cells from the corner: the left wall runs to the left of it, the right wall to the right.
  const was = onWall(start.rect), width = was.to - was.from;
  const middle = (was.left ? -1 : 1) * (was.from + width / 2) * TILE_W + dx, left = middle < 0;
  const along = Math.abs(middle) / TILE_W - width / 2, turn = left === was.left ? start.flip : !start.flip;
  return left ? snap(id, turn, 0, along) : snap(id, turn, along, 0);
}

/** The place nearest to `want` where the thing fits, or null when there is none facing that way. */
export function nearest(id: Furniture, want: Spot, layout: HomeLayout, own: readonly Furniture[]): Spot | null {
  const turn = !!want.turn, [wi, wj] = want.at ?? [placed(id, want).rect[0], placed(id, want).rect[2]];
  const first = snap(id, turn, wi, wj), ok = (s: Spot) => fits(id, { ...layout, [id]: { ...layout[id], ...s } }, own);
  if (ok(first)) return first;
  const lowest = snap(id, turn, 0, 0).at!, highest = snap(id, turn, TILES, TILES).at!;
  let best: Spot | null = null, bestD = Infinity;
  for (let i = lowest[0]; i <= highest[0] + E; i += 1 / STEP) for (let j = lowest[1]; j <= highest[1] + E; j += 1 / STEP) {
    const d = (i - wi) ** 2 + (j - wj) ** 2;
    if (d >= bestD) continue;
    const s = snap(id, turn, i, j);
    if (ok(s)) { best = s; bestD = d; }
  }
  return best;
}

/** Turn a thing to face the other way, about its own middle. A thing on a wall moves to the same place on the
    other wall. Either way it lands on the nearest place it fits, or null when it cannot face that way here. */
export function turned(id: Furniture, layout: HomeLayout, own: readonly Furniture[]): Spot | null {
  const now = placed(id, layout[id]), [i0, i1, j0, j1] = now.rect, turn = !now.flip;
  if (hangs(id)) { const { left, from } = onWall(now.rect); return nearest(id, { turn, at: left ? [from, 0] : [0, from] }, layout, own); }
  const wide = i1 - i0, deep = j1 - j0;
  return nearest(id, { turn, at: [(i0 + i1) / 2 - deep / 2, (j0 + j1) / 2 - wide / 2] }, layout, own);
}

/** The thing a tap lands on: the one drawn at that cell, or else the nearest one within `reach` cells. */
export function thingAt(room: Grid, x: number, y: number, among: readonly Furniture[], reach = 0): Furniture | null {
  let best: Furniture | null = null, bestD = Infinity;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const who = room.own?.[y + dy]?.[x + dx] as Furniture | null | undefined, d = dx * dx + dy * dy;
    if (who && d < bestD && among.includes(who)) { best = who; bestD = d; }
  }
  return best;
}
