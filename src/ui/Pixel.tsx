import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { paint, unregister } from "../pixel/canvas";
import type { Grid } from "../pixel/grid";
import { textGrid } from "../pixel/font";
import { blank, stamp, fillPoly, rect, put } from "../pixel/grid";
import { character, overhead, type Look } from "../pixel/character";
import { TOMATO, POOP } from "../pixel/props";
import { bodyEffects } from "../pixel/health-art";
import { appearance, type Health } from "../../shared/health";
import { icon } from "../pixel/icons";
import { currentSheetInk, PHASES } from "../pixel/phase";
import type { Phase } from "../../shared/time";

export function Pixel({ grid, scale, label, className, style }: { grid: Grid; scale: number; label?: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { if (ref.current) paint(ref.current, grid, scale); }, [grid, scale]);
  useEffect(() => { const cv = ref.current; return () => { if (cv) unregister(cv); }; }, []);
  return <canvas ref={ref} className={`px ${className || ""}`} role="img" aria-label={label || "pixel art"} style={style} />;
}

function subscribeHeadingInk(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-phase"] });
  return () => observer.disconnect();
}

/** Pixel headings use readable theme ink unless a scene provides its own palette. */
export function PixelText({ text, max = 340, color, shadow = "", scales = [3, 2] }: { text: string; max?: number; color?: string; shadow?: string; scales?: number[] }) {
  const themeInk = useSyncExternalStore(subscribeHeadingInk, currentSheetInk, () => "#2b2540");
  const ink = color ?? themeInk;
  const g = useMemo(() => textGrid(text, ink, shadow), [text, ink, shadow]);
  const scale = scales.find(s => g.w * s <= max) ?? 1;
  return <Pixel grid={g} scale={scale} label={text} />;
}

export function Icon({ name, scale = 2, color }: { name: string; scale?: number; color?: string }) {
  const g = useMemo(() => icon(name, color), [name, color]);
  return <Pixel grid={g} scale={scale} label={name} />;
}

export { headGrid } from "../pixel/portrait";

/** A character standing on a little grass tile, with their health effects. Animated by `frame`.
    `health` is null for someone without meters (waiting at the bus stop). */
export function tileScene(look: Look, opts: { health?: Health | null; throwFrame?: number; frame?: number; w?: number; h?: number; blink?: boolean; phase?: Phase } = {}): Grid {
  const { health = null, frame = 0, w = 56, blink = false } = opts;
  const app = appearance(health);
  // A dunce cone or crown needs headroom, so the scene grows upward to fit it.
  const over = overhead(look);
  const h = (opts.h ?? 50) + Math.max(0, (over?.h ?? 0) - ((opts.h ?? 50) - 16 - 23));
  const g = blank(w, h);
  const cx = Math.floor(w / 2), feetY = h - 16;
  const ground = PHASES[opts.phase ?? "day"].world;
  fillPoly(g, [[cx, feetY - 9], [cx + 22, feetY + 2], [cx, feetY + 13], [cx - 22, feetY + 2]], ground("#addb96"));
  fillPoly(g, [[cx - 22, feetY + 2], [cx, feetY + 13], [cx, feetY + 16], [cx - 22, feetY + 5]], ground("#c19a72"));
  fillPoly(g, [[cx, feetY + 13], [cx + 22, feetY + 2], [cx + 22, feetY + 5], [cx, feetY + 16]], ground("#a07c5c"));
  const content = (app.dirt === "none" || app.dirt === "sparkle") && app.face !== "flat" && app.face !== "frown";
  const dy = content && frame % 10 < 2 ? -1 : 0;
  if (app.dirt === "poop") for (const [px, py] of [[cx - 20, feetY + 1], [cx + 12, feetY + 4]]) stamp(g, POOP, px, py);
  const sprite = character(look, { tomatoed: app.splat, face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", blink: blink || frame % 17 === 5 });
  stamp(g, sprite, cx - 8, feetY - 22 + dy);
  if (over) stamp(g, over, cx - 8, feetY - 22 + dy - over.h);
  bodyEffects((sprite, x, y) => stamp(g, sprite, x, Math.max(0, y)), app, cx, feetY, frame);
  if (opts.throwFrame !== undefined && opts.throwFrame >= 0 && opts.throwFrame < 3) {
    const path = [[0, 3], [7, -1], [15, 2]];
    const [x, y] = path[opts.throwFrame];
    stamp(g, TOMATO, x, feetY - 23 + y);
  }
  return g;
}

/** A character with a soft shadow under the feet and no ground tile, for the detail sheet. Animated by `frame`.
    The sprite stands at column `cx`; `shadow` is one solid color. */
export function characterScene(look: Look, opts: { health?: Health | null; frame?: number; w?: number; h?: number; cx?: number; shadow: string; blink?: boolean; garden?: boolean; night?: boolean }): Grid {
  const { health = null, frame = 0, w = 34, cx = 14, shadow, blink = false } = opts;
  const app = appearance(health);
  const over = overhead(look);
  const h = (opts.h ?? 34) + Math.max(0, (over?.h ?? 0) - ((opts.h ?? 34) - 6 - 23));
  const g = blank(w, h);
  const feetY = h - 6;
  if (opts.garden) {
    // A quiet little garden, composed behind the character on the same pixel grid.
    const leaf = opts.night ? "#547b83" : "#a4c8ba";
    const petal = opts.night ? "#b5a6cd" : "#d9b9d8";
    const ground = opts.night ? "#344e63" : "#d3e7df";
    fillPoly(g, [[cx - 23, feetY], [cx - 15, feetY - 4], [cx + 16, feetY - 4], [cx + 24, feetY + 1], [cx + 15, feetY + 5], [cx - 17, feetY + 5]], ground);
    for (const [x, y] of [[cx - 20, feetY - 2], [cx + 18, feetY - 1]]) {
      rect(g, x, y - 3, 1, 5, leaf);
      rect(g, x - 2, y, 2, 1, leaf);
      rect(g, x + 1, y - 1, 2, 1, leaf);
      rect(g, x - 1, y - 5, 3, 3, petal);
      put(g, x, y - 4, opts.night ? "#ddcba0" : "#fff1c6");
    }
    const skyDetail = opts.night ? "#7a91b1" : "#c4ddea";
    for (const [x, y] of [[7, 9], [46, 5]]) {
      if (opts.night) {
        rect(g, x, y - 1, 1, 3, skyDetail); rect(g, x - 1, y, 3, 1, skyDetail);
      } else {
        rect(g, x, y, 7, 2, skyDetail); rect(g, x + 2, y - 2, 3, 2, skyDetail);
      }
    }
  }
  // shadow: an ellipse tested at each cell center
  for (let y = feetY - 2; y <= feetY + 5; y++) for (let x = cx - 12; x <= cx + 12; x++) {
    if (x < 0 || x >= w || y < 0 || y >= h) continue;
    if (((x + 0.5 - cx) / 10) ** 2 + ((y + 0.5 - (feetY + 1.5)) / 2.6) ** 2 <= 1) g.cells[y][x] = shadow;
  }
  const content = (app.dirt === "none" || app.dirt === "sparkle") && app.face !== "flat" && app.face !== "frown";
  const dy = content && frame % 10 < 2 ? -1 : 0;
  if (app.dirt === "poop") for (const [px, py] of [[cx - 13, feetY - 1], [cx + 7, feetY + 2]]) stamp(g, POOP, px, py);
  const sprite = character(look, { tomatoed: app.splat, face: app.face, muddy: app.dirt === "stink" || app.dirt === "poop", blink: blink || frame % 17 === 5 });
  stamp(g, sprite, cx - 8, feetY - 22 + dy);
  if (over) stamp(g, over, cx - 8, feetY - 22 + dy - over.h);
  bodyEffects((sp, x, y) => stamp(g, sp, x, Math.max(0, y)), app, cx, feetY, frame);
  return g;
}
