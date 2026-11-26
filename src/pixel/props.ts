/* Small sprites: effects around characters and town props. All char maps + palettes. */
import { fromRows } from "./grid.js";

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
export const POOP = fromRows(["...d...", "..dbd..", ".dbhbd.", "dbbbbbd", ".ddddd."], { d: "#7a5233", b: "#946440", h: "#b07c52" }, "poop");
export const ANGER = fromRows(["rr.rr", "r...r", ".....", "r...r", "rr.rr"], { r: "#ef6b7f" }, "anger");
export const GROWL = [
  fromRows([".y.y.", "y.y.y"], { y: "#f0b35a" }, "growl a"),
  fromRows(["y.y.y", ".y.y."], { y: "#f0b35a" }, "growl b"),
];
export const HEART = fromRows([".a.a.", "aaaaa", "aaaaa", ".aaa.", "..a.."], { a: "#f58a9b" }, "heart");
export const SPARK = fromRows(["..y..", "..y..", "yyoyy", "..y..", "..y.."], { y: "#ffd36e", o: "#fff6d8" }, "spark");
export const SPARK_S = fromRows([".y.", "yoy", ".y."], { y: "#ffd36e", o: "#fff6d8" }, "spark small");
export const COIN = fromRows([".yyy.", "yoyyy", "yoyyy", "yyyyy", ".yyy."], { y: "#f6c25b", o: "#fff1b8" }, "coin");

export const TREE = fromRows([
  ".....gggg.....", "...gggggggg...", "..gggGgggggg..", ".ggggggGggggg.", "ggGggggggggGgg", "gggggGgggggggg",
  "ggggggggGggggg", ".ggggggggggg..", "..gdggggdgg...", "...ddddddd....", "......tt......", "......tt......", "......tt......",
], { g: "#8cc47a", G: "#b0d99a", d: "#6ea463", t: "#9a7656" }, "tree");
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
