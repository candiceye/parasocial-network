/* Welfare dogs: three of them sit outside the home of a caretaker who can afford to
   help their ward but has left them stinky or hungry. Each wears a red and blue siren. */
import { fromRows, type Grid } from "./grid";

/** Siren lights. Never tinted, so they glow at night (see EMISSIVE in phase.ts). */
export const SIREN = { red: "#ff4d5e", blue: "#4d8dff", redOff: "#a8475a", blueOff: "#3f5fa8" };

/** Tap target for the dogs outside one caretaker's home. */
export const WELFARE_TAP = "welfare:";

// Sitting, facing right. R and B are the two siren lights, s its band, v the vest, y the badge.
const ROWS = [
  "................",
  "................",
  "........RRBB....",
  "........RRBB....",
  ".......ssssss...",
  ".......bbbbbb...",
  "......dbbbbbbb..",
  "......ddbbkbbb..",
  "......ddbbbbbbbk",
  ".......dbbbbwww.",
  "........bbbbb...",
  ".......vvvvvb...",
  "......vvvyvvbb..",
  ".....vvvvvvvbb..",
  "....bvvvvvvvbb..",
  "...bbbbbbbbbbb..",
  "..bbbbbbbb.bb...",
  ".dbbbbbbb..bb...",
  "d.bbbbbb...bb...",
  "d..wwww....ww...",
];
// The German shepherd: a tall upright ear (e) whose tip curls forward a little, a dark muzzle (m),
// and a dark saddle and tail (a).
const SHEPHERD = [
  "................",
  ".......e........",
  "......eeRRBB....",
  ".....eeeRRBB....",
  ".....eessssss...",
  ".....eebbbbbb...",
  "......abbbbbbb..",
  "......aabbkbbb..",
  "......aabbbbmmmk",
  ".......abbbbmmm.",
  "........bbbbb...",
  ".......vvvvvb...",
  "......vvvyvvbb..",
  ".....vvvvvvvbb..",
  "....avvvvvvvbb..",
  "...aaaaabbbbbb..",
  "..aaaabbbb.bb...",
  ".aaaabbbb..bb...",
  "a.aabbbb...bb...",
  "a..wwww....ww...",
];
const COATS: { rows: string[]; pal: Record<string, string> }[] = [
  { rows: ROWS, pal: { b: "#d9a066", d: "#a8714f", w: "#fbf3e6", k: "#2b2540" } },                                   // golden
  { rows: SHEPHERD, pal: { b: "#cf9150", a: "#3f3340", e: "#3f3340", m: "#3f3340", w: "#e9c690", k: "#2b2540" } },   // German shepherd
  { rows: ROWS, pal: { b: "#6b4a3a", d: "#4c3328", w: "#9a735a", k: "#221a26" } },                                   // dark brown
];
// Mirrored to face left, keeping red on the left of the siren.
const mirror = (rows: string[]) => rows.map(r => [...r].reverse().join("").replace("BBRR", "RRBB"));
export const DOG_W = 16, DOG_H = ROWS.length;

const cache = new Map<string, Grid>();
/** One dog. `lit` is the siren half that is on; `left` faces it left. */
export function dogSprite(coat: number, lit: "red" | "blue", left = false): Grid {
  const key = `${coat % COATS.length}${lit}${left}`;
  let g = cache.get(key);
  if (!g) {
    const { rows, pal } = COATS[coat % COATS.length];
    g = fromRows(left ? mirror(rows) : rows, { ...pal, v: "#5b6aa6", y: "#f6c25b", s: "#d8d8ee",
      R: lit === "red" ? SIREN.red : SIREN.redOff, B: lit === "blue" ? SIREN.blue : SIREN.blueOff }, "welfare dog");
    cache.set(key, g);
  }
  return g;
}

/** The same three dogs off duty, as pets at home: no siren, no vest. */
export function petDog(coat: number, left = false): Grid {
  const key = `pet${coat % COATS.length}${left}`;
  let g = cache.get(key);
  if (!g) {
    const { rows, pal } = COATS[coat % COATS.length];
    // Drop the siren and its band (keeping an upright ear beside them), and give the chest back its coat.
    const plain = rows.map(r => r.replace(/[RBs]/g, ".").replace(/[vy]/g, "b")).filter((_, k, all) => all.slice(0, k + 1).some(row => /[^.]/.test(row)));
    g = fromRows(left ? plain.map(r => [...r].reverse().join("")) : plain, pal, "pet dog");
    cache.set(key, g);
  }
  return g;
}
