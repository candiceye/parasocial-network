/* Softserve characters: 16 x 24 cells, no outline. Shapes are separated only by
   color, soft pastel palette, tiny dot face, pastel shine band on the hair.
   Built as a material map (one key per cell), then shaded per material:
   a darker tone on the bottom/right edge and under the fringe, never blended. */
import { hexRGB, mix, mul } from "./color.js";
import type { Grid } from "./grid.js";

/* Option lists are APPEND ONLY. Their order is the saved-look encoding used by
   the install icon URL (shared/avatar-icon.ts), so old URLs keep decoding the
   same way. The customizer shows the *_MENU lists, which are in display order. */
export const HAIRSTYLES = ["Short", "Bob", "Long", "Bun", "Curly", "Spiky",
  "Long side part", "Wolf cut", "Long curls", "Curly top", "Afro", "Locs", "Braids", "Slick", "Bald"] as const;
export const FACIAL_HAIRS = ["None", "Scruff", "Beard", "Mustache"] as const;
export const HATS = ["None", "Cap", "Beanie", "Cowboy", "Santa", "Football helmet", "Cat ears", "Party hat"] as const;
export const OUTFITS = ["Jacket", "Tee", "Hoodie", "Tank", "Dress", "Vertical stripe", "Horizontal stripe"] as const;
export type HairStyle = (typeof HAIRSTYLES)[number];
export type FacialHair = (typeof FACIAL_HAIRS)[number];
export type Hat = (typeof HATS)[number];
export type Outfit = (typeof OUTFITS)[number];
/** Display order for the customizer. Curly is the original curly style and stays selectable. */
export const HAIR_MENU: readonly HairStyle[] = ["Short", "Long", "Long side part", "Bob", "Wolf cut", "Bun", "Long curls", "Spiky",
  "Curly top", "Curly", "Afro", "Locs", "Braids", "Slick", "Bald"];
export const HAT_MENU: readonly Hat[] = HATS;
export const OUTFIT_MENU: readonly Outfit[] = ["Jacket", "Tee", "Vertical stripe", "Horizontal stripe", "Hoodie", "Tank", "Dress"];

export const SKINS = ["#fde7d6", "#f6d0b1", "#e8b48f", "#cf9670", "#a8714f", "#7a5038"];
export const HAIR_COLORS = ["#4d4066", "#6b4a3a", "#a87650", "#e8bf6a", "#f4e1a1", "#e0806c", "#f2a7c3", "#9fb4e8"];
export const TOP_COLORS = ["#f7a396", "#f9cf7e", "#a5d8a4", "#93c5ef", "#c5aef0", "#fbf3e6", "#7a7396", "#f5abc9"];

export interface Look {
  hair: HairStyle; hat: Hat; hairColor: string; skin: string;
  outfit: Outfit; top: string; bag: boolean;
  /** Added after launch. Missing means "None", so older saved looks render unchanged. */
  facialHair?: FacialHair;
}
export const DEFAULT_LOOK: Look = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: true, facialHair: "None" };

export function normalizeLook(raw: unknown): Look {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Look>;
  const pick = <T,>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  return {
    hair: pick(r.hair, HAIRSTYLES, DEFAULT_LOOK.hair),
    hat: pick(r.hat, HATS, DEFAULT_LOOK.hat),
    hairColor: pick(r.hairColor, HAIR_COLORS, DEFAULT_LOOK.hairColor),
    skin: pick(r.skin, SKINS, DEFAULT_LOOK.skin),
    outfit: pick(r.outfit, OUTFITS, DEFAULT_LOOK.outfit),
    top: pick(r.top, TOP_COLORS, DEFAULT_LOOK.top),
    bag: typeof r.bag === "boolean" ? r.bag : DEFAULT_LOOK.bag,
    facialHair: pick(r.facialHair, FACIAL_HAIRS, "None"),
  };
}

export const W = 16, H = 24;

function check(rows: string[], name: string, keys: string) {
  rows.forEach((r, i) => {
    if (r.length !== W) throw new Error(`${name}: row ${i} is ${r.length} wide, expected ${W}: "${r}"`);
    for (const ch of r) if (ch !== "." && !keys.includes(ch)) throw new Error(`${name}: unknown key "${ch}"`);
  });
  return rows;
}

const BODY = check([
  "................",
  "................",
  "................",
  "....ssssssss....",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "...ssssssssss...",
  "....ssssssss....",
  "......ssss......",
  "...tttttttttt...",
  "..atttttttttta..",
  ".aa.tttttttt.aa.",
  ".aa.tttttttt.aa.",
  ".aa.tttttttt.aa.",
  ".AA.tttttttt.AA.",
  "....jjjjjjjj....",
  "....jjj..jjj....",
  "....jjj..jjj....",
  "....fff..fff....",
  "...ffff..ffff...",
], "body", "sAtajf");
if (BODY.length !== H) throw new Error(`body has ${BODY.length} rows`);

const HAIR: Record<HairStyle, string[]> = {
  Short: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hh........hh..",
    "..hh........hh..",
    "..h..........h..",
  ],
  Bob: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhhhhhhhhhh.",
    ".hhh........hhh.",
    ".hhh........hhh.",
    ".hh..........hh.",
    ".hh..........hh.",
    ".hhh........hhh.",
    "..hh........hh..",
  ],
  Long: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhh..hhhhhh.",
    ".hhhh......hhhh.",
    ".hhh........hhh.",
    ".hh..........hh.",
    ".hh..........hh.",
    ".hhh........hhh.",
    ".hhhh......hhhh.",
    ".hhhh......hhhh.",
    "..hh........hh..",
    "..hh........hh..",
    "..hh........hh..",
    "...h........h...",
  ],
  Bun: [
    "......hHhh......",
    "......hhhh......",
    "....hhhhhhhh....",
    "...hHHhhhhHHh...",
    "..hhhhhhhhhhhh..",
    "..hhh......hhh..",
    "..hh........hh..",
    "..h..........h..",
  ],
  Curly: [
    "....hh.hh.hh....",
    "...hhhhhhhhhh...",
    "..hhHHhkhhHHhh..",
    ".hhHHhhhhkhHHhh.",
    "hhkhhhkhhhhhkhhh",
    "hhhhkhhhhkhhhhhh",
    "hhhh........hhhh",
    ".hhh........hhh.",
    "hhk..........khh",
    ".hh..........hh.",
    "hhh..........hhh",
    ".h............h.",
  ],
  Spiky: [
    "....h...h...h...",
    "...hh..hhh.hhh..",
    "..hhhHhhhHHhhh..",
    ".hhHHhhhhhhHHhh.",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hhh.h..h.hhh..",
    "..hh........hh..",
    "..h..........h..",
  ],

  // A low part over the right brow and a longer sweep over the left temple.
  "Long side part": [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhhhhhh.hhh.",
    ".hhhhhhhh...hhh.",
    ".hhhhhh.....hhh.",
    ".hhhh........hh.",
    ".hhh.........hh.",
    ".hhh........hhh.",
    ".hhhh......hhhh.",
    ".hhhh......hhhh.",
    "..hh........hh..",
    "..hh........hh..",
    "..hh........hh..",
    "...h........h...",
  ],
  "Wolf cut": [
    "................",
    "....h......h....",
    "....hHHhhHHh....",
    "..hhhhhhhhhhhh..",
    ".hhHHhhhhhhHHhh.",
    ".hhhhhhhhhhhhhh.",
    "..hhhh.hh.hhhh..",
    "..hhh......hhh..",
    ".hhh........hhh.",
    "hhhh........hhhh",
    "..hh........hh..",
    ".hhh........hhh.",
    "hhhh........hhhh",
    "..hhh......hhh..",
    "..hhh......hhh..",
    ".hhh........hhh.",
    "hhh..........hhh",
    "..hh........hh..",
    "..h..........h..",
  ],
  "Long curls": [
    "................",
    "....hh....hh....",
    "...hhhhhhhhhh...",
    "..hHHhhhhhhHHh..",
    "..hhhhhhhhhhhh..",
    ".hhhhhhhhhhhhhh.",
    "hhhhhh....hhhhhh",
    ".hhhhh....hhhhh.",
    ".hhh........hhh.",
    "hhhh........hhhh",
    ".hhhhzzzzzzhhhh.",
    "zhhhhzzzzzzhhhhz",
    "hhhhzzzzzzzzhhhh",
    "hhhhzzzzzzzzhhhh",
    "zhhhzzzzzzzzhhhz",
    "hhhhzzzzzzzzhhhh",
    "hhhhhzzzzzzhhhhh",
    ".hhh........hhh.",
  ],
  "Curly top": [
    "................",
    "....hh.hh.hh....",
    "...hhhhhhhhhh...",
    "..hhwhhhhhhwhh..",
    ".hhhhwwhhhwwhhh.",
    ".hhhhhhhhhhhhhh.",
    ".hhhh.hhhh.hhhh.",
    "..hh........hh..",
    "..h..........h..",
  ],
  Afro: [
    "....hhhhhhhh....",
    "..hhhhhhhhhhhh..",
    ".hhhHHhhhhHHhhh.",
    ".hhhhhhhhhhhhhh.",
    "hhhhhhhhhhhhhhhh",
    "hhhhhh....hhhhhh",
    "hhhhh......hhhhh",
    "hhhhh......hhhhh",
    "hhhh........hhhh",
    ".hhh........hhh.",
    ".hh..........hh.",
    "..h..........h..",
  ],
  Locs: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    "hhhhhh....hhhhhh",
    "hhkhhh....hhhkhh",
    "hhkhhh....hhhkhh",
    "hhkhh......hhkhh",
    "hhkhh......hhkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkh........hkhh",
    "hhkhh......hhkhh",
    "h..h........h..h",
    "...h........h...",
  ],
  Braids: [
    "................",
    ".....hhhhhh.....",
    "...hhHHhhHHhh...",
    "..hHHhhhhhhHHh..",
    ".hhhhhhhhhhhhhh.",
    ".hhhhhh..hhhhhh.",
    ".hhhh......hhhh.",
    ".hhh........hhh.",
    "..hh........hh..",
    "..hw........wh..",
    ".hhh........hhh.",
    "hhw..........whh",
    ".hhh........hhh.",
    "..hwh......hwh..",
    ".hhh........hhh.",
    "hhw..........whh",
    ".hhh........hhh.",
    "..vv........vv..",
    "..hh........hh..",
  ],
  Slick: [
    "................",
    "................",
    "....hhhhhhh.....",
    "..hhHHhhhh.hhh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhhhhhhh..",
    "..hhhhhhh..hhh..",
    "..hhh.......hh..",
    "..hh........h...",
  ],
  Bald: [
    "................",
    "................",
    "................",
    "................",
    ".....WW.........",
    "....W...........",
  ],
};
for (const [k, rows] of Object.entries(HAIR)) check(rows, `hair ${k}`, "hHkwWzv");

const HAT_ROWS: Record<Hat, string[]> = {
  None: [],
  Cap: [
    "................",
    ".....qqqqqq.....",
    "...qqqrrqqqqq...",
    "..qqqqqqqqqqqq..",
    "..qqqqqqqqqqqq..",
    ".rrrrrrrrrrrrrr.",
  ],
  Beanie: [
    ".......rr.......",
    ".....qqqqqq.....",
    "...qqqqqqqqqq...",
    "..qqqqqqqqqqqq..",
    "..qqqqqqqqqqqq..",
    "..rrrrrrrrrrrr..",
    "..rrrrrrrrrrrr..",
  ],
  Cowboy: [
    "................",
    ".....qq..qq.....",
    "....qqqqqqqq....",
    "....qqqqqqqq....",
    "q...rrrrrrrr...q",
    "qqqqqqqqqqqqqqqq",
  ],
  // The Santa cap folds to the right and ends in a white pom.
  Santa: [
    "......qqqqq.....",
    "....qqqqqqqqq...",
    "...qqqqqqqqqqq..",
    "..qqqqqqqqqqqqoo",
    "..qqqqqqqqqqqqoo",
    ".oooooooooooooo.",
    ".oooooooooooooo.",
  ],
  "Football helmet": [
    "......qQQq......",
    "....qqqQQqqq....",
    "...qqqqQQqqqq...",
    "..qqqqqQQqqqqq..",
    "..qqqqqQQqqqqq..",
    "..rrrrrrrrrrrr..",
    "..qq........qq..",
    "..qq........qq..",
    "..qq........qq..",
    "..qooooooooooq..",
  ],
  "Cat ears": [
    "..q..........q..",
    "..qq........qq..",
    ".qqPq......qPqq.",
    ".qPPqq....qqPPq.",
    ".qqqqqq..qqqqqq.",
  ],
  "Party hat": [
    ".......oo.......",
    ".......qq.......",
    "......qQQq......",
    ".....qqQQqq.....",
    "....rrrrrrrr....",
  ],
};
/** Hats that sit on top of the hair instead of replacing the hair under them. */
const PERCHED_HATS: readonly Hat[] = ["Cat ears", "Party hat"];
/** Fixed hat colors. Cap and Beanie follow the top color, Cat ears follow the hair color. */
const HAT_COLORS: Partial<Record<Hat, string>> = {
  Cowboy: "#b98251", Santa: "#cb4855", "Football helmet": "#576eab", "Party hat": "#a572c3",
};

/* Facial hair masks. Row 0 is the eye row (y = 8). They only paint over bare skin,
   under any hat, and the face is drawn on top, so the mouth always stays visible. */
const FACIAL_Y = 8;
const FACIAL: Record<FacialHair, string[]> = {
  None: [],
  Scruff: [
    "................",
    "................",
    "...g........g...",
    "....gg....gg....",
    "......gggg......",
  ],
  Beard: [
    "...y........y...",
    "...y........y...",
    "...yy......yy...",
    "....yyy..yyy....",
    "......yyyy......",
  ],
  Mustache: [
    "................",
    "......yyyy......",
    ".....y....y.....",
  ],
};
for (const [k, rows] of Object.entries(FACIAL)) check(rows, `facial hair ${k}`, "gy");
for (const [k, rows] of Object.entries(HAT_ROWS)) check(rows, `hat ${k}`, "qQrPo");

const OUTFIT_COLORS: Record<Outfit, { pants: string; shoes: string }> = {
  "Vertical stripe": { pants: "#7d8fb8", shoes: "#ffffff" },
  "Horizontal stripe": { pants: "#7d8fb8", shoes: "#ffffff" },
  Jacket: { pants: "#8fa3cf", shoes: "#6f6a8e" },
  Tee: { pants: "#8f89b0", shoes: "#ffffff" },
  Hoodie: { pants: "#7f7ba3", shoes: "#ffffff" },
  Tank: { pants: "#d9c7a5", shoes: "#ffffff" },
  Dress: { pants: "#8f89b0", shoes: "#7a7396" },
};

const INK = "#4d4066";
const lum = (c: string) => { const [r, g, b] = hexRGB(c); return 0.299 * r + 0.587 * g + 0.114 * b; };
export const loOf = (c: string) => mix(mul(c, 0.88), "#7a5a9a", 0.1);
const skinLo = (c: string) => mix(mul(c, 0.95), "#e08a7a", 0.16);

type Ramp = string | { mid: string; lo?: string; band?: number; under?: string };

function shade(K: (string | null)[][], ramps: Record<string, Ramp>): (string | null)[][] {
  const empty = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || K[y][x] === null;
  return K.map((row, y) => row.map((k, x) => {
    if (k === null) return null;
    const r = ramps[k];
    if (r === undefined) throw new Error(`character: key "${k}" has no color`);
    if (typeof r === "string") return r;
    let lo = empty(x, y + 1);
    for (let i = 1; i <= (r.band || 1); i++) if (empty(x + i, y)) lo = true;
    if (r.under && y > 0 && K[y - 1][x] !== null && r.under.includes(K[y - 1][x]!)) lo = true;
    return lo && r.lo ? r.lo : r.mid;
  }));
}

export type CharMood = "fresh" | "stinky" | "hungry" | "pooped";
export interface CharOpts { tomatoed?: boolean; mood?: CharMood; frame?: number; blink?: boolean }

/** Material map for a look + mood. Exported for tests. */
export function materialMap(look: Look, mood: CharMood = "fresh", frame = 0, blink = false): (string | null)[][] {
  const M: (string | null)[][] = BODY.map(r => [...r].map(ch => (ch === "." ? null : ch)));
  const set = (x: number, y: number, v: string | null) => { if (x >= 0 && y >= 0 && x < W && y < H) M[y][x] = v; };
  const is = (x: number, y: number, v: string) => x >= 0 && y >= 0 && x < W && y < H && M[y][x] === v;
  const of = look.outfit;

  // outfits
  if (of === "Jacket") for (let y = 13; y <= 18; y++) { set(7, y, "i"); set(8, y, "i"); }
  const stripes = of === "Vertical stripe" || of === "Horizontal stripe";
  if (of === "Tee" || of === "Dress" || stripes) for (let y = 16; y <= 18; y++) for (const x of [1, 2, 13, 14]) if (is(x, y, "a") || is(x, y, "A")) set(x, y, "A");
  if (stripes) {
    // Stripes recolor shirt and sleeve cells: every other column, or two rows across.
    for (let y = 13; y <= 18; y++) for (let x = 1; x <= 14; x++) {
      const on = of === "Vertical stripe" ? x % 2 === 0 : y === 14 || y === 17;
      if (on && (is(x, y, "t") || is(x, y, "a"))) set(x, y, "S");
    }
  }
  if (of === "Hoodie") {
    for (const x of [4, 5, 10, 11]) set(x, 12, "t");
    for (const y of [14, 15]) { set(6, y, "i"); set(9, y, "i"); }
    for (let x = 5; x <= 10; x++) set(x, 17, "a");
  }
  if (of === "Tank") {
    for (let x = 3; x <= 12; x++) set(x, 13, x === 5 || x === 10 ? "t" : x >= 6 && x <= 9 ? "A" : null);
    for (const x of [2, 13]) set(x, 14, "A");
    for (const x of [3, 12]) set(x, 14, null);
    for (let y = 15; y <= 18; y++) for (const x of [1, 2, 13, 14]) set(x, y, "A");
    for (let x = 4; x <= 11; x++) { if (is(x, 21, "j")) set(x, 21, "L"); }
  }
  if (of === "Dress") {
    for (let x = 4; x <= 11; x++) set(x, 19, "d");
    for (let x = 3; x <= 12; x++) set(x, 20, "d");
    for (const x of [4, 5, 6, 9, 10, 11]) set(x, 21, "L");
  }
  if (look.bag) {
    for (let y = 13; y <= 17; y++) { set(4, y, "b"); set(11, y, "b"); }
  }

  // hair (z only fills empty cells, so back hair stays behind clothes and arms), then hat over it
  HAIR[look.hair].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "z" ? M[y][x] === null : ch !== ".") set(x, y, ch); }));
  const hat = HAT_ROWS[look.hat];
  if (hat.length) {
    // Most hats replace the hair above the brim; cat ears and the party hat perch on top of it.
    if (!PERCHED_HATS.includes(look.hat)) {
      for (let y = 0; y < hat.length - 1; y++) for (let x = 0; x < W; x++) if (M[y][x] && "hHkwWzv".includes(M[y][x]!)) set(x, y, null);
    }
    hat.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") set(x, y, ch); }));
  }
  // facial hair: bare skin only, so hats and hair stay on top of it
  FACIAL[look.facialHair ?? "None"].forEach((r, i) => [...r].forEach((ch, x) => {
    if (ch !== "." && is(x, FACIAL_Y + i, "s")) set(x, FACIAL_Y + i, ch);
  }));

  // face
  const upset = mood !== "fresh";
  if (mood === "fresh") {
    if (!blink) { set(5, 8, "e"); set(10, 8, "e"); }
    set(4, 9, "p"); set(11, 9, "p");
    set(7, 10, "m"); set(8, 10, "m");
  } else if (mood === "pooped") {
    set(4, 6, "e"); set(5, 7, "e"); set(11, 6, "e"); set(10, 7, "e");
    set(5, 8, "e"); set(10, 8, "e");
    set(4, 9, "x"); set(11, 9, "x");
    set(7, 10, "e"); set(8, 10, "e"); set(6, 11, "e"); set(9, 11, "e");
  } else {
    set(4, 7, "e"); set(11, 7, "e");
    if (!blink) { set(5, 8, "e"); set(10, 8, "e"); }
    if (mood === "hungry") { set(7, 10, "m"); set(8, 10, "m"); set(7, 11, "m"); set(8, 11, "m"); }
    else { set(7, 10, "e"); set(8, 10, "e"); }
  }

  // shaking fists when pooped (every other frame)
  if (mood === "pooped" && frame % 2 === 0) {
    for (let y = 15; y <= 18; y++) for (const x of [1, 2, 13, 14]) set(x, y, null);
    const sleeve = of === "Tank" ? "A" : "a";
    for (const [x, y] of [[2, 14], [1, 13], [1, 12], [13, 14], [14, 13], [14, 12]] as const) set(x, y, sleeve);
    for (const [x, y] of [[0, 10], [1, 10], [0, 11], [1, 11], [14, 10], [15, 10], [14, 11], [15, 11]] as const) set(x, y, "A");
  }

  // mud spots when stinky or worse
  if (upset) {
    for (const [x, y, k] of [[6, 15, "u"], [7, 16, "U"], [10, 17, "u"], [11, 16, "U"], [5, 20, "u"], [10, 21, "u"], [4, 23, "u"], [11, 22, "u"], [3, 9, "u"], [12, 10, "u"]] as const) {
      if (M[y][x] && !"eHmpx".includes(M[y][x]!)) set(x, y, k);
    }
  }
  return M;
}

export function character(look: Look, opts: CharOpts = {}): Grid {
  const { mood = "fresh", frame = 0, blink = false } = opts;
  const K = materialMap(look, opts.tomatoed && mood === "fresh" ? "stinky" : mood, frame, blink);
  const top = look.top, hair = look.hairColor, skin = look.skin;
  const oc = OUTFIT_COLORS[look.outfit];
  const sleeve = mix(top, loOf(top), 0.55);
  const hatC = look.hat === "Cat ears" ? hair : HAT_COLORS[look.hat] ?? top;
  const hatBand = look.hat === "Cap" ? loOf(loOf(top)) : look.hat === "Beanie" ? mix(top, "#ffffff", 0.45) : loOf(hatC);
  const stripeC = lum(top) > 205 ? mix(top, "#764554", 0.42) : mix(top, "#fff5e8", 0.72);
  const skinRamp = { mid: skin, lo: skinLo(skin) };
  const ramps: Record<string, Ramp> = {
    s: { ...skinRamp, under: "hHkqrwQ" },
    A: skinRamp, L: skinRamp,
    e: INK, m: "#e07d86", p: mix(skin, "#f48a8a", 0.4), x: mix(skin, "#e0455f", 0.55),
    h: { mid: hair, lo: loOf(hair) }, H: mix(hair, "#ffffff", 0.32), k: loOf(hair),
    w: mix(hair, "#ffeadc", 0.24), z: loOf(hair), v: top, y: { mid: hair, lo: loOf(hair) },
    g: mix(skin, hair, 0.33), W: mix(skin, "#fff2dd", 0.54), S: { mid: stripeC, lo: loOf(stripeC), band: 2, under: "sABgy" },
    t: { mid: top, lo: loOf(top), band: 2, under: "sABgy" },
    a: { mid: sleeve, lo: loOf(sleeve) },
    i: { mid: "#fbf3e6", lo: "#e8dccd", under: "s" },
    d: { mid: top, lo: loOf(top), band: 2 },
    j: { mid: oc.pants, lo: loOf(oc.pants), under: "tidb" },
    f: { mid: oc.shoes, lo: oc.shoes === "#ffffff" ? "#dcd7ea" : loOf(oc.shoes) },
    b: { mid: "#8fd0c4", lo: "#72b8ab" }, B: { mid: "#f0c27a", lo: "#d9a75e" },
    q: { mid: hatC, lo: loOf(hatC) }, r: hatBand,
    Q: mix(hatC, "#ffffff", 0.38), o: "#ffffff", P: mix(hatC, "#ffb9b7", 0.6),
    u: "#9b7457", U: "#7d5b42",
  };
  const cells = shade(K, ramps);
  if (opts.tomatoed) {
    for (const [x, y] of [[4, 4], [5, 4], [4, 5], [3, 6], [4, 7], [11, 9], [12, 9], [11, 10], [7, 14], [8, 14], [6, 15], [7, 15], [8, 15], [9, 15], [8, 16], [8, 17], [5, 18]]) {
      if (cells[y][x]) cells[y][x] = y % 3 ? "#ed6253" : "#ba4445";
    }
  }
  return { w: W, h: H, cells };
}
