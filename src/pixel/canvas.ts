/* Rendering: 1 cell = 1 canvas pixel, CSS upscale by a whole number only.
   Every painted canvas is registered so the pixel check can audit it. */
import { hexRGB } from "./color";
import type { Grid } from "./grid";

export interface PixelRecord { cv: HTMLCanvasElement; g: Grid; scale: number }
const REGISTRY = new Set<PixelRecord>();
const BY_CANVAS = new WeakMap<HTMLCanvasElement, PixelRecord>();

export function paint(cv: HTMLCanvasElement, g: Grid, scale: number) {
  if (!Number.isInteger(scale) || scale < 1) throw new Error(`scale must be a whole number, got ${scale}`);
  if (cv.width !== g.w) cv.width = g.w;
  if (cv.height !== g.h) cv.height = g.h;
  cv.style.width = `${g.w * scale}px`;
  cv.style.height = `${g.h * scale}px`;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  const img = ctx.createImageData(g.w, g.h), d = img.data;
  for (let y = 0; y < g.h; y++) {
    const row = g.cells[y];
    for (let x = 0; x < g.w; x++) {
      const c = row[x]; if (!c) continue;
      const [r, gg, b] = hexRGB(c), i = (y * g.w + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  let rec = BY_CANVAS.get(cv);
  if (!rec) { rec = { cv, g, scale }; BY_CANVAS.set(cv, rec); REGISTRY.add(rec); }
  rec.g = g; rec.scale = scale;
}

export function unregister(cv: HTMLCanvasElement) {
  const rec = BY_CANVAS.get(cv);
  if (rec) { REGISTRY.delete(rec); BY_CANVAS.delete(cv); }
}

/** Audit every live pixel canvas: whole-number scale, alpha 0 or 255, palette colors only. */
export function pixelCheck(): { ok: boolean; count: number; problems: string[] } {
  const problems: string[] = [];
  let count = 0;
  for (const rec of REGISTRY) {
    const { cv, g, scale } = rec;
    if (!cv.isConnected) continue;
    count++;
    const label = cv.getAttribute("aria-label") || cv.dataset.px || "canvas";
    if (!Number.isInteger(scale)) problems.push(`${label}: scale ${scale}`);
    if (cv.style.width !== `${g.w * scale}px` || cv.style.height !== `${g.h * scale}px`) problems.push(`${label}: css size is not grid x scale`);
    const cs = getComputedStyle(cv);
    if (cs.imageRendering !== "pixelated" && cs.imageRendering !== "crisp-edges") problems.push(`${label}: image-rendering ${cs.imageRendering}`);
    if (cs.transform !== "none") problems.push(`${label}: has a transform`);
    if (cs.opacity !== "1") problems.push(`${label}: opacity ${cs.opacity}`);
    if (cs.borderRadius !== "0px") problems.push(`${label}: border radius`);
    const pal = new Set<string>();
    for (const row of g.cells) for (const c of row) if (c) pal.add(c.toLowerCase());
    const d = cv.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a !== 0 && a !== 255) { problems.push(`${label}: partial alpha ${a}`); break; }
      if (a === 255) {
        const hex = "#" + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, "0")).join("");
        if (!pal.has(hex)) { problems.push(`${label}: off-palette ${hex}`); break; }
      }
    }
  }
  return { ok: problems.length === 0, count, problems };
}

declare global { interface Window { pixelCheck?: typeof pixelCheck } }
if (typeof window !== "undefined") window.pixelCheck = pixelCheck;
