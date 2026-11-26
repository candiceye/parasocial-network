/* Time-of-day palettes. Tinting maps each whole cell's color to a new color. */
import { mix, mul } from "./color";
import type { Grid } from "./grid";
import type { Phase } from "../../shared/time";

export const PHASES: Record<Phase, { label: string; sky: string; world: (c: string) => string; chars: (c: string) => string; lit: number; ui: string }> = {
  sunrise: { label: "Sunrise", sky: "#f6c1c8", world: c => mix(c, "#ff9fb4", 0.18), chars: c => mix(c, "#ff9fb4", 0.08), lit: 0.25, ui: "#2b2540" },
  day: { label: "Day", sky: "#cfe8f4", world: c => c, chars: c => c, lit: 0, ui: "#2b2540" },
  afternoon: { label: "Afternoon", sky: "#f6dba6", world: c => mix(c, "#ffb352", 0.16), chars: c => mix(c, "#ffb352", 0.07), lit: 0.1, ui: "#2b2540" },
  night: { label: "Night", sky: "#22284d", world: c => mix(mul(c, 0.45), "#2a3470", 0.3), chars: c => mix(mul(c, 0.74), "#3d4585", 0.14), lit: 0.65, ui: "#e8e6f5" },
};

/** Colors that glow and are never tinted (lit windows, lamps, stars, moon). */
export const EMISSIVE = new Set(["#ffe9a3", "#fff3c4", "#fffbe6", "#ffd98a"]);
const cache: Partial<Record<Phase, { w: Map<string, string>; c: Map<string, string> }>> = {};

export function applyPhase(g: Grid, phase: Phase): Grid {
  if (phase === "day") return g;
  const P = PHASES[phase];
  const m = cache[phase] || (cache[phase] = { w: new Map(), c: new Map() });
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.cells[y][x];
    if (!c || EMISSIVE.has(c)) continue;
    const isChar = g.lay?.[y][x] === "c";
    const map = isChar ? m.c : m.w;
    let out = map.get(c);
    if (!out) { out = (isChar ? P.chars : P.world)(c); map.set(c, out); }
    g.cells[y][x] = out;
  }
  return g;
}
