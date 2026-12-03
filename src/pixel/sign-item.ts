import { fromRows } from "./grid";

/** A lilac marker with a mint cap, a pale nib holder, and a dark felt tip. */
export const MARKER_ITEM = fromRows([
  "......ccc.",
  ".....cHHc.",
  "....cHHHc.",
  "...blllHc.",
  "..bllllb..",
  ".bllllb...",
  ".blllb....",
  "..ttb.....",
  ".nt.......",
  "n.........",
], { c: "#83bcb4", H: "#c4e9de", b: "#9c8bc6", l: "#c7b5e5", t: "#e2dcca", n: "#625479" }, "marker item");
export const welcomeMessage = (name: string) => `Welcome to ${name.trim()}`;
