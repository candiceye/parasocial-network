/* Small sprites: effects around characters and town props. All char maps + palettes. */
import { blank, fromRows, type Grid } from "./grid.js";

const R = (...a: (string | number)[]) => { let s = ""; for (let k = 0; k < a.length; k += 2) s += (a[k] as string).repeat(a[k + 1] as number); return s; };

export const FLY_A = fromRows(["w.w", ".k."], { k: "#4d4066", w: "#c9dbe6" }, "fly a");
export const FLY_B = fromRows(["...", "wkw"], { k: "#4d4066", w: "#c9dbe6" }, "fly b");
export const STINK = [
  fromRows([".g", "g.", "g.", ".g", ".g", "g."], { g: "#8cc06a" }, "stink a"),
  fromRows(["g.", ".g", ".g", "g.", "g.", ".g"], { g: "#8cc06a" }, "stink b"),
];
export const TOMATO = fromRows([
  "....gg...", "..rrgrr..", ".rhhgrrr.", "rhhrrrrrd", "rrrrrrrrd", ".rrrrrrd.", "..ddddd..",
], { g: "#588657", h: "#ffa28b", r: "#e95e50", d: "#bd4547" }, "tomato");
/** The app icon tomato: 10 x 8 so it sits exactly in the middle of the 16 x 16 icon (3 cells of room left and right, 4 above and below). */
export const ICON_TOMATO = fromRows([
  "....gg....", "..rrgrrr..", ".rhhgrrrr.", "rhhrrrrrrd", "rrrrrrrrrd", "rrrrrrrrrd", ".rrrrrrrd.", "..dddddd..",
], { g: "#588657", h: "#ffa28b", r: "#e95e50", d: "#bd4547" }, "icon tomato");
export const POOP = fromRows(["...d...", "..dbd..", ".dbhbd.", "dbbbbbd", ".ddddd."], { d: "#7a5233", b: "#946440", h: "#b07c52" }, "poop");
export const GROWL = [
  fromRows([".y.y.", "y.y.y"], { y: "#f0b35a" }, "growl a"),
  fromRows(["y.y.y", ".y.y."], { y: "#f0b35a" }, "growl b"),
];
export const HEART = fromRows([".a.a.", "aaaaa", "aaaaa", ".aaa.", "..a.."], { a: "#f58a9b" }, "heart");
export const SPARK = fromRows(["..y..", "..y..", "yyoyy", "..y..", "..y.."], { y: "#ffd36e", o: "#fff6d8" }, "spark");
export const SPARK_S = fromRows([".y.", "yoy", ".y."], { y: "#ffd36e", o: "#fff6d8" }, "spark small");
export const TWINKLE = fromRows(["o"], { o: "#fff6d8" }, "twinkle");
export const COIN = fromRows([".yyy.", "yoyyy", "yoyyy", "yyyyy", ".yyy."], { y: "#f6c25b", o: "#fff1b8" }, "coin");

export const TREE = fromRows([
  ".....gggg.....", "...gggggggg...", "..gggGgggggg..", ".ggggggGggggg.", "ggGggggggggGgg", "gggggGgggggggg",
  "ggggggggGggggg", ".ggggggggggg..", "..gdggggdgg...", "...ddddddd....", "......tt......", "......tt......", "......tt......",
], { g: "#8cc47a", G: "#b0d99a", d: "#6ea463", t: "#9a7656" }, "tree");
/** Paint a blob of overlapping circles: lower-right cells in shade, a few upper-left highlights. */
function foliage(w: number, h: number, blobs: [number, number, number][], trunk: [number, number, number] | null, name: string): Grid {
  const g = blank(w, h);
  const LEAF = "#8cc47a", HI = "#b0d99a", SHADE = "#6ea463", BARK = "#9a7656";
  if (trunk) { const [tx, ty, th] = trunk; for (let y = ty; y < ty + th; y++) for (let x = tx; x < tx + 2; x++) g.cells[y][x] = x === tx ? BARK : "#87664a"; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hit = blobs.find(([cx, cy, r]) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
    if (!hit) continue;
    const [cx, cy, r] = hit, d = (x + 0.5 - cx) + (y + 0.5 - cy);
    g.cells[y][x] = d > r * 0.55 ? SHADE : d < -r * 0.75 && (x + y) % 3 === 0 ? HI : LEAF;
  }
  if (!g.cells.flat().some(Boolean)) throw new Error(`${name} is empty`);
  return g;
}
/** A tall park tree: a stacked canopy on a long trunk. */
export const TALL_TREE = foliage(18, 30, [[9, 6, 5], [6.5, 11, 5.5], [11.5, 11.5, 5.5], [9, 16, 6]], [8, 20, 10], "tall tree");
/** A full round bush, where small trees used to be. */
export const SHRUB = foliage(12, 7, [[4, 4, 3.6], [8, 3.8, 3.6], [6, 3, 3]], null, "shrub");
export const BUSH = fromRows(["..ggg..", ".gGggg.", "gggggGg", ".ggggg."], { g: "#8cc47a", G: "#b0d99a" }, "bush");
export const FLOWERS = fromRows(["p...y", ".....", "..p.."], { p: "#f5abc9", y: "#f9df7e" }, "flowers");
export const CONE = fromRows([".o.", ".w.", "ooo"], { o: "#f3955e", w: "#ffffff" }, "cone");
export const LAMP = fromRows(["lll", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", "ppp"],
  { l: "#fff3c4", p: "#6c6690" }, "lamp");
export const SHELTER = fromRows([
  R("r", 20), R("r", 20), R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1),
  ...Array(7).fill(R(".", 1, "p", 1, "g", 16, "p", 1, ".", 1)),
  R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1), R(".", 1, "p", 1, ".", 1, "b", 14, ".", 1, "p", 1, ".", 1),
  R(".", 1, "p", 1, ".", 1, "k", 1, ".", 12, "k", 1, ".", 1, "p", 1, ".", 1),
  R(".", 1, "p", 1, ".", 16, "p", 1, ".", 1),
], { r: "#f3a08f", p: "#6c6690", g: "#d6ebf5", b: "#b08a66", k: "#6c6690" }, "shelter");
export const SIGN = fromRows(["bbbbb", "bwwwb", "bwbwb", "bwwwb", "bbbbb", "..p..", "..p..", "..p..", "..p..", "..p.."],
  { b: "#7fa8d8", w: "#ffffff", p: "#6c6690" }, "bus sign");
