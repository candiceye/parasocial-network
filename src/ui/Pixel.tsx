import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { paint, unregister } from "../pixel/canvas";
import type { Grid } from "../pixel/grid";
import { textGrid } from "../pixel/font";
import { blank, stamp, fillPoly } from "../pixel/grid";
import { character, type Look, type CharMood } from "../pixel/character";
import { TOMATO, HEART, SPARK, FLY_A, FLY_B, STINK, POOP, ANGER, GROWL } from "../pixel/props";
import { icon, INK } from "../pixel/icons";

export function Pixel({ grid, scale, label, className, style }: { grid: Grid; scale: number; label?: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { if (ref.current) paint(ref.current, grid, scale); }, [grid, scale]);
  useEffect(() => { const cv = ref.current; return () => { if (cv) unregister(cv); }; }, []);
  return <canvas ref={ref} className={`px ${className || ""}`} role="img" aria-label={label || "pixel art"} style={style} />;
}

/** Pixel heading drawn on the art grid. Picks the biggest whole-number scale that fits. */
export function PixelText({ text, max = 340, color = "#ffffff", shadow = INK, scales = [3, 2] }: { text: string; max?: number; color?: string; shadow?: string; scales?: number[] }) {
  const g = useMemo(() => textGrid(text, color, shadow), [text, color, shadow]);
  const scale = scales.find(s => g.w * s <= max) ?? 1;
  return <Pixel grid={g} scale={scale} label={text} />;
}

export function Icon({ name, scale = 2, color }: { name: string; scale?: number; color?: string }) {
  const g = useMemo(() => icon(name, color), [name, color]);
  return <Pixel grid={g} scale={scale} label={name} />;
}

export { headGrid, moodFromBars } from "../pixel/portrait";

/** A character standing on a little grass tile, with mood effects. Animated by `frame`. */
export function tileScene(look: Look, opts: { tomatoed?: boolean; throwFrame?: number; mood?: CharMood; frame?: number; w?: number; h?: number; hearts?: boolean; blink?: boolean } = {}): Grid {
  const { mood = "fresh", frame = 0, w = 56, h = 50, hearts = false, blink = false } = opts;
  const g = blank(w, h);
  const cx = Math.floor(w / 2), feetY = h - 16;
  fillPoly(g, [[cx, feetY - 9], [cx + 22, feetY + 2], [cx, feetY + 13], [cx - 22, feetY + 2]], "#addb96");
  fillPoly(g, [[cx - 22, feetY + 2], [cx, feetY + 13], [cx, feetY + 16], [cx - 22, feetY + 5]], "#c19a72");
  fillPoly(g, [[cx, feetY + 13], [cx + 22, feetY + 2], [cx + 22, feetY + 5], [cx, feetY + 16]], "#a07c5c");
  let dx = 0, dy = 0;
  if (mood === "pooped") { dx = [0, 1, 0, -1][frame % 4]; dy = frame % 2 ? -1 : 0; }
  else if (mood === "fresh" && frame % 10 < 2) dy = -1;
  if (mood === "pooped") for (const [px, py] of [[cx - 20, feetY + 1], [cx + 12, feetY + 4]]) stamp(g, POOP, px, py);
  stamp(g, character(look, { tomatoed: opts.tomatoed, mood, frame, blink: blink || frame % 17 === 5 }), cx - 8 + dx, feetY - 22 + dy);
  if (!opts.tomatoed && mood === "fresh" && hearts) {
    stamp(g, HEART, 3, 6 + (frame % 4 < 2 ? 0 : -1)); stamp(g, HEART, w - 9, 2 + (frame % 4 < 2 ? -1 : 0));
    stamp(g, SPARK, w - 11, 18); stamp(g, SPARK, 6, 20);
  }
  if (opts.throwFrame !== undefined && opts.throwFrame >= 0 && opts.throwFrame < 3) {
    const path = [[0, 3], [7, -1], [15, 2]];
    const [x, y] = path[opts.throwFrame];
    stamp(g, TOMATO, x, feetY - 23 + y);
  }
  if (opts.tomatoed && mood === "fresh") stamp(g, GROWL[frame % 2], cx + 9, feetY - 7);
  if (mood !== "fresh") {
    const orbit = [[13, 0], [9, -6], [0, -8], [-9, -6], [-13, 0], [-9, 5], [0, 6], [9, 5]];
    [0, 3, 5].slice(0, mood === "stinky" ? 2 : 3).forEach((off, n) => { const [ox, oy] = orbit[(frame + off) % 8]; stamp(g, (frame + n) % 2 ? FLY_A : FLY_B, cx - 1 + ox, feetY - 18 + oy); });
    [[-14, 0], [13, 3]].forEach(([sx, p2]) => stamp(g, STINK[(frame + p2) % 2], cx + sx, Math.max(0, feetY - 12 - ((frame + p2) % 6))));
    if (mood !== "stinky") stamp(g, GROWL[frame % 2], cx + 9, feetY - 7);
    if (mood === "pooped" && frame % 4 < 2) stamp(g, ANGER, cx + 8 + dx, Math.max(0, feetY - 28 + dy));
  }
  return g;
}

