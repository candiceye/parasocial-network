/* How Clean and Fed look around a character. Shared by the town, tile scenes and portraits,
   so every surface draws the same effects from the same appearance.
   Fed picks the face (see character.ts). Clean picks the dirt:
     3 sparkles, 2 nothing, 1 stink lines and flies, 0 poop on the ground, flies and stink lines.
   Shiny (both full) adds more sparkles.
   Everything is whole cells. Effects move about 5 fps (one step per frame). */
import type { Appearance } from "../../shared/health.js";
import { stamp, type Grid } from "./grid.js";
import { GROWL, FLY_A, FLY_B, SPARK, SPARK_S, STINK, TWINKLE } from "./props.js";

export type Stamper = (sprite: Grid, x: number, y: number) => void;

/** One twinkle slot: nothing, a dot, a small star, then back. */
function twinkle(stampAt: Stamper, x: number, y: number, step: number, big = false) {
  const k = ((step % 8) + 8) % 8;
  if (k === 1 || k === 4) stampAt(TWINKLE, x + 1, y + 1);
  else if (k === 2 || k === 3) stampAt(big ? SPARK : SPARK_S, x, y);
}

const SLOTS: [number, number, number, boolean][] = [[-14, -24, 0, false], [11, -27, 3, true], [-13, -9, 5, false], [14, -13, 2, false]];

/** Effects around a standing character. (cx, feetY) is the point between the feet. */
export function bodyEffects(stampAt: Stamper, a: Appearance, cx: number, feetY: number, frame: number, phase = 0) {
  if (a.dirt === "sparkle") {
    const slots = a.shiny ? SLOTS : SLOTS.slice(0, 3);
    slots.forEach(([sx, sy, off, big], i) => twinkle(stampAt, cx + sx, feetY + sy, frame + off + phase * (i + 1), big && a.shiny));
  }
  if (a.dirt === "stink" || a.dirt === "poop") {
    const orbit = [[13, 0], [9, -6], [0, -8], [-9, -6], [-13, 0], [-9, 5], [0, 6], [9, 5]];
    const flies = a.dirt === "stink" ? [0, 4] : [0, 3, 5];
    flies.forEach((off, n) => { const [ox, oy] = orbit[(frame + off) % 8]; stampAt((frame + n) % 2 ? FLY_A : FLY_B, cx - 1 + ox, feetY - 18 + oy); });
    [[-14, 0], [13, 3]].forEach(([sx, p2]) => stampAt(STINK[(frame + p2) % 2], cx + sx, feetY - 12 - ((frame + p2) % 6)));
  }
  if (a.face === "frown") stampAt(GROWL[frame % 2], cx + 9, feetY - 7);
}

/** Effects around a head and shoulders portrait (24 x 24). Fewer, and kept inside the tile. */
export function headEffects(g: Grid, a: Appearance, frame: number) {
  const at: Stamper = (sprite, x, y) => stamp(g, sprite, x, y);
  if (a.dirt === "sparkle") {
    twinkle(at, 0, 1, frame, false);
    twinkle(at, 19, 3 + (a.shiny ? 0 : 1), frame + 3, a.shiny);
    twinkle(at, 1, 12, frame + 5, false);
    if (a.shiny) twinkle(at, 20, 13, frame + 2, false);
  }
  if (a.dirt === "stink" || a.dirt === "poop") {
    stamp(g, STINK[frame % 2], 0, 8 - frame % 3);
    stamp(g, STINK[(frame + 1) % 2], 22, 10 - frame % 3);
  }
  if (a.dirt === "poop") {
    stamp(g, frame % 2 ? FLY_A : FLY_B, 2 + frame % 4, 2);
    stamp(g, frame % 2 ? FLY_B : FLY_A, 19 - frame % 3, 4);
  }
}

