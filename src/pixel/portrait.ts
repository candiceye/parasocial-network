import { character, overhead, type Look } from "./character.js";
import { blank, stamp } from "./grid.js";
import { appearance, type Health } from "../../shared/health.js";
import { headEffects } from "./health-art.js";

/** Head and shoulders on a square 24 x 24 tile, centered. `health` is null for someone without meters (waiting at the bus stop). */
export function headGrid(look: Look, health: Health | null = null, bg: string | null = "#efe6d4", frame = 0) {
  const app = appearance(health);
  const grid = blank(24, 24, bg);
  const ch = character(look, { tomatoed: app.splat, face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop" });
  // 16 wide in a 24 wide grid: centered across, head and shoulders centered down.
  // A dunce cone or crown pushes the head down so it fits in the tile.
  const over = overhead(look), top = 4 + Math.max(0, (over?.h ?? 0) - 4);
  stamp(grid, ch, 4, top);
  if (over) stamp(grid, over, 4, top - over.h);
  headEffects(grid, app, frame);
  return grid;
}
