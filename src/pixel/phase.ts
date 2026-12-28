/* Time-of-day palettes. Tinting maps each whole cell's color to a new color. */
import { mix, mul } from "./color";
import type { Grid } from "./grid";
import { SIREN } from "./dog";
import type { Phase } from "../../shared/time";

export const PHASES: Record<Phase, { label: string; sky: string; world: (c: string) => string; chars: (c: string) => string; lit: number; ui: string }> = {
  sunrise: { label: "Sunrise", sky: "#f6c1c8", world: c => mix(c, "#ff9fb4", 0.18), chars: c => mix(c, "#ff9fb4", 0.08), lit: 0.25, ui: "#2b2540" },
  day: { label: "Day", sky: "#cfe8f4", world: c => c, chars: c => c, lit: 0, ui: "#2b2540" },
  afternoon: { label: "Afternoon", sky: "#f6dba6", world: c => mix(c, "#ffb352", 0.16), chars: c => mix(c, "#ffb352", 0.07), lit: 0.1, ui: "#2b2540" },
  night: { label: "Night", sky: "#22284d", world: c => mix(mul(c, 0.45), "#2a3470", 0.3), chars: c => mix(mul(c, 0.74), "#3d4585", 0.14), lit: 0.65, ui: "#e8e6f5" },
};

/** Pixel avatar tile color for avatars shown on sheets, matching the themed sheet surface. */
export const AVATAR_BG: Record<Phase, string> = { sunrise: "#f1d3cf", day: "#efe6d4", afternoon: "#f3dfb0", night: "#3b4482" };
/** Empty checkbox fill on sheets, matching the themed surface. */
const SHEET_SOFT: Record<Phase, string> = { sunrise: "#fbefec", day: "#fffaf0", afternoon: "#fbf3e0", night: "#3b4482" };
export function currentSheetSoft(): string {
  return SHEET_SOFT[(document.documentElement.dataset.phase as Phase | undefined) ?? "day"] ?? SHEET_SOFT.day;
}
/** Character-card pixel fills match the scoped member-sheet CSS palette. */
const MEMBER_SHEET_FILLS: Record<Phase, { row: string; panel: string }> = {
  sunrise: { row: "#fff3f0", panel: "#efd3d1" },
  day: { row: "#f2f9fd", panel: "#cde3f0" },
  afternoon: { row: "#fff7e7", panel: "#eddbb4" },
  night: { row: "#324963", panel: "#354f70" },
};
export function currentMemberSheetFills() {
  return MEMBER_SHEET_FILLS[(document.documentElement.dataset.phase as Phase | undefined) ?? "day"] ?? MEMBER_SHEET_FILLS.day;
}
/** A soft ground shadow on the sheet surface (one solid color, a bit darker than the sheet). */
const SHEET_SHADOW: Record<Phase, string> = { sunrise: "#e6c9c6", day: "#e0d4ba", afternoon: "#e7d4ac", night: "#222753" };
export function currentSheetShadow(): string {
  return SHEET_SHADOW[(document.documentElement.dataset.phase as Phase | undefined) ?? "day"] ?? SHEET_SHADOW.day;
}
/** Pixel icon ink on sheets: dark on light surfaces, light on the night surface. */
export function currentSheetInk(): string {
  return document.documentElement.dataset.phase === "night" ? "#ece9fa" : "#2b2540";
}
export function currentAvatarBg(): string {
  return AVATAR_BG[(document.documentElement.dataset.phase as Phase | undefined) ?? "day"] ?? AVATAR_BG.day;
}

/** Colors that glow and are never tinted (lit windows, lamps, stars, moon). */
/** Car lights at night: never tinted so they glow. pool, poolCore and tailGlow are the night road
    lit warm or red (the tinted night road is #3c3e58). */
export const CAR_LIGHT = {
  head: "#ffe9a3", tail: "#ff6b6b", brake: "#ff8e8e",
  pool: "#80746a", poolCore: "#b19b76", tailGlow: "#774c5e",
};
export const EMISSIVE = new Set(["#ffe9a3", "#fff3c4", "#fffbe6", "#ffd98a", "#d9b868", "#d8d8ee", "#e9e3c6", ...Object.values(CAR_LIGHT), ...Object.values(SIREN)]);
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

/** The meadow's color in this light: what sits under the backdrop at the bottom edge of the screen
    (and what Safari's bottom bar picks up). At night the backdrop dims the ground toward the sky.
    index.html carries a copy of this table for the first paint; tests/ground.test.ts keeps them equal. */
export function groundColor(phase: Phase): string {
  const meadow = PHASES[phase].world("#90c880");
  return phase === "night" ? mix(meadow, PHASES.night.sky, 0.22) : meadow;
}
