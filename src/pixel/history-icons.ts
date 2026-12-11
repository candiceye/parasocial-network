/* Tiny pictures for the History feed: one per kind of event, each centered in the same 12 x 12 box. */
import { blank, fromRows, stamp, type Grid } from "./grid";
import { BOWL, BUBBLE, icon } from "./icons";
import { STAFF_ITEM } from "./locust";
import { ICON_TOMATO, POOP, STINK } from "./props";
import { MARKER_ITEM } from "./sign-item";

const SIZE = 12;
function boxed(src: Grid): Grid {
  if (src.w > SIZE || src.h > SIZE) throw new Error("history icon is larger than its box");
  const out = blank(SIZE, SIZE);
  stamp(out, src, Math.floor((SIZE - src.w) / 2), Math.floor((SIZE - src.h) / 2));
  return out;
}

const UNDO = fromRows(["..o.....", ".oo.....", "oooooo..", ".oo...o.", "..o....o", ".......o", "......o.", "..oooo.."], { o: "#b5524f" }, "undo arrow");
const EMPTY_BOWL = fromRows([
  "rrrrrrrrrr", "rwwwwwwwwr", ".rrrrrrrr.", "..rrrrrr..", "..dddddd..",
], { r: "#e9746a", w: "#fffaf0", d: "#b5524f" }, "empty bowl");
const STINKY = (() => { const g = blank(8, 6); stamp(g, STINK[0], 0, 0); stamp(g, STINK[1], 3, 0); stamp(g, STINK[0], 6, 0); return g; })();

const ICONS = {
  check: boxed(icon("check", "#5fa653")), undo: boxed(UNDO), tomato: boxed(ICON_TOMATO), locust: boxed(STAFF_ITEM),
  fed: boxed(BOWL), clean: boxed(BUBBLE), hungry: boxed(EMPTY_BOWL), stinky: boxed(STINKY), poop: boxed(POOP),
  sign: boxed(MARKER_ITEM), rename: boxed(icon("pen", "#9c8bc6")),
};

/** The picture for one History row, from the same kind and detail the wording uses. */
export function historyIcon(kind: string, detail?: string | null): Grid {
  if (kind === "undo") return ICONS.undo;
  if (kind === "tomato") return ICONS.tomato;
  if (kind === "locust") return ICONS.locust;
  if (kind === "sign") return ICONS.sign;
  if (kind === "rename") return ICONS.rename;
  if (kind === "dirty") return detail === "clean0" ? ICONS.poop : detail?.startsWith("fed") ? ICONS.hungry : ICONS.stinky;
  if (detail === "fed") return ICONS.fed;
  if (detail === "clean") return ICONS.clean;
  return ICONS.check;
}
