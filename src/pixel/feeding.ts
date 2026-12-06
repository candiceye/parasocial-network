import { appearance, type Health } from "../../shared/health";
import { character, stampOverhead, type Look } from "./character";
import { blank, stamp, type Grid } from "./grid";
import { bodyEffects } from "./health-art";
import { HEART, POOP, SPARK_S } from "./props";

/** One cell grid for the feeding modal. Frames run at 10 fps and reset when
 * the use is confirmed. A pending request never changes the ward's health.
 * Success: bites at 0–5, new face at 6, hearts at 10. No tile or CSS motion. */
export function feedingScene(
  look: Look,
  before: Health,
  after: Health | null,
  frame: number,
  burger: Grid,
  reducedMotion = false,
  shadow = "#d8c6a0",
): Grid {
  const tick = Math.max(0, Math.floor(frame));
  const fed = !!after && (reducedMotion || tick >= 6);
  const health = fed ? after! : before;
  const app = appearance(health);
  const g = blank(48, 44);
  const cx = 24, feetY = 36;
  const hop = !reducedMotion && fed && tick < 10 ? [0, -1, -2, -1][tick - 6] : 0;
  for (let y = feetY; y <= feetY + 4; y++) for (let x = cx - 11; x <= cx + 11; x++) {
    if (((x + 0.5 - cx) / 10) ** 2 + ((y + 0.5 - feetY - 2) / 2.2) ** 2 <= 1) g.cells[y][x] = shadow;
  }
  // Feeding changes Fed only: existing mud, splats and Clean effects stay visible.
  if (app.dirt === "poop") {
    stamp(g, POOP, cx - 14, feetY - 1);
    stamp(g, POOP, cx + 8, feetY + 1);
  }
  stamp(g, character(look, {
    face: app.face,
    tomatoed: app.splat,
    muddy: app.dirt === "stink" || app.dirt === "poop",
    blink: !reducedMotion && tick % 23 === 19,
  }), cx - 8, feetY - 24 + hop);
  stampOverhead(g, look, cx - 8, feetY - 24 + hop);
  bodyEffects((art, x, y) => stamp(g, art, x, y), app, cx, feetY + hop, reducedMotion ? 0 : Math.floor(tick / 2));

  if (!fed) {
    // The burger waits beside the mouth until the server confirms the use.
    const approaching = after ? 6 : reducedMotion ? 0 : Math.min(4, tick);
    const bx = 3 + approaching * 2, by = reducedMotion ? 22 : 22 - Math.min(2, Math.floor(approaching / 2));
    const bite = after ? Math.floor(tick / 2) + 1 : 0;
    const remaining = blank(burger.w, burger.h);
    for (let y = 0; y < burger.h; y++) for (let x = 0; x < burger.w; x++) {
      // Discrete mouth-side bites, then a final small piece. Never resize the sprite.
      const bitten = bite === 1 ? x >= burger.w - 4 && y < 6
        : bite === 2 ? x >= burger.w - 7 && y < 9
        : bite >= 3 ? x >= 5 || y < 7 : false;
      if (!bitten) remaining.cells[y][x] = burger.cells[y][x];
    }
    stamp(g, remaining, bx, by);
  } else if (reducedMotion || tick >= 10) {
    const rise = reducedMotion ? 0 : Math.min(5, Math.floor((tick - 10) / 2));
    stamp(g, HEART, cx + 9, 13 - rise);
    stamp(g, SPARK_S, cx - 14, 17 - Math.floor(rise / 2));
  }
  return g;
}
