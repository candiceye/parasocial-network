/* Softserve characters: 16 x 24 cells, no outline. Shapes are separated only by
   color, soft pastel palette, tiny dot face, pastel shine band on the hair.
   Built as a material map (one key per cell), then shaded per material:
   a darker tone on the bottom/right edge and under the fringe, never blended. */
import { hexRGB, mix, mul } from "./color.js";
import { blank, fromRows, stamp, type Grid, type Layer } from "./grid.js";
import type { Face } from "../../shared/health.js";

/* Option lists are APPEND ONLY. Their order is the saved-look encoding used by
   the install icon URL (shared/avatar-icon.ts), so old URLs keep decoding the
   same way. The customizer shows the *_MENU lists, which are in display order. */
export const HAIRSTYLES = ["Short", "Bob", "Long", "Bun", "Curly", "Spiky",
  "Long side part", "Wolf cut", "Long curls", "Curly top", "Afro", "Locs", "Braids", "Slick", "Bald", "Mohawk", "Short emo", "Short curls"] as const;
export const FACIAL_HAIRS = ["None", "Scruff", "Beard", "Mustache"] as const;
export const HATS = ["None", "Cap", "Beanie", "Cowboy", "Santa", "Football helmet", "Cat ears", "Party hat", "Bear ears", "Hair bow"] as const;
export const OUTFITS = ["Jacket", "Tee", "Hoodie", "Tank", "Dress", "Vertical stripe", "Horizontal stripe", "Gym tank", "Basketball jersey", "Crop top + shorts", "Bikini top + pants", "Football jersey", "Polka dot shirt"] as const;
export type HairStyle = (typeof HAIRSTYLES)[number];
export type FacialHair = (typeof FACIAL_HAIRS)[number];
export type Hat = (typeof HATS)[number];
export type Outfit = (typeof OUTFITS)[number];
export const BOTTOMS = ["Pants", "Shorts", "Skirt", "Tighty whities", "Long skirt"] as const;
export type Bottom = (typeof BOTTOMS)[number];
export const BOTTOM_MENU: readonly Bottom[] = ["Pants", "Shorts", "Skirt", "Long skirt", "Tighty whities"];
/** Display order for the customizer. Curly is the original curly style and stays selectable. */
export const HAIR_MENU: readonly HairStyle[] = ["Short", "Long", "Long side part", "Bob", "Wolf cut", "Bun", "Long curls", "Spiky",
  "Curly top", "Curly", "Afro", "Locs", "Braids", "Slick", "Bald", "Mohawk", "Short emo", "Short curls"];
export const HAT_MENU: readonly Hat[] = HATS.filter(hat => hat !== "Party hat");
export const OUTFIT_MENU: readonly Outfit[] = ["Jacket", "Polka dot shirt", "Vertical stripe", "Horizontal stripe", "Hoodie", "Gym tank", "Basketball jersey", "Crop top + shorts", "Bikini top + pants", "Football jersey"];

export const NATURAL_SKINS = ["#fde7d6", "#f6d0b1", "#e8b48f", "#cf9670", "#a8714f", "#7a5038",
  "#f9dcc4", "#dca889", "#bd8663", "#956343", "#603c2e", "#c5a27f"];
// Append new colors so existing avatar-icon indices keep their meaning.
export const FANTASY_SKINS = ["#a9d5a0", "#46745b", "#9fcbea", "#4d659c", "#f1b0c8", "#ad557c", "#c7afe9", "#74548f"];
export const SKINS = [...NATURAL_SKINS, ...FANTASY_SKINS];
export const HAIR_COLORS = ["#4d4066", "#6b4a3a", "#a87650", "#e8bf6a", "#f4e1a1", "#e0806c", "#f2a7c3", "#9fb4e8", "#292635",
  "#3b302e", "#89503d", "#b66f4d", "#c99772", "#d8c8b8", "#9b6b83", ...SKINS];
export const TOP_COLORS = ["#f7a396", "#f9cf7e", "#a5d8a4", "#93c5ef", "#c5aef0", "#fbf3e6", "#7a7396", "#f5abc9",
  "#292635", "#686875", "#b2b0b8", "#6b4a3a", "#a87650",
  "#c95660", "#813d55", "#c97f5e", "#d6ae4b", "#929858", "#46745b", "#458f88", "#b9e3cf",
  "#3e4e7c", "#5e83be", "#a6b8df", "#79518d", "#dec9ec", "#e8bdc5", "#d8c3a1", "#d8e0e4",
  "#ff4fa3", "#c7f52b", "#42424c", "#ff9147", "#ffffff"];

export interface Look {
  hair: HairStyle; hat: Hat; hairColor: string; skin: string;
  outfit: Outfit; top: string; bag: boolean;
  /** Added after launch. Missing means "None", so older saved looks render unchanged. */
  facialHair?: FacialHair;
  /** Optional for old saved looks, which retain their original paired colors and cuts. */
  hatColor?: string;
  bottomColor?: string;
  bottom?: Bottom;
  shoes?: boolean;
  shoeColor?: string;
  /** Set by the app from the weekly caretaker leaderboard. Never saved with a look. */
  award?: Award;
}
/** First place floats a crown over their head. Last place wears the dunce cap and a potato sack. */
export type Award = "crown" | "dunce";
export const DEFAULT_LOOK: Look = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: false, facialHair: "None" };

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
    ...(HAT_COLOR_OPTIONS.includes(r.hatColor!) ? { hatColor: r.hatColor } : {}),
    ...(BOTTOM_COLORS.includes(r.bottomColor!) ? { bottomColor: r.bottomColor } : {}),
    ...(BOTTOMS.includes(r.bottom!) ? { bottom: r.bottom } : {}),
    ...(typeof r.shoes === "boolean" ? { shoes: r.shoes } : {}),
    ...(SHOE_COLORS.includes(r.shoeColor!) ? { shoeColor: r.shoeColor } : {}),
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
    "..hHHhhhhhhHHh..",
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
  "Short emo": [
    "................",
    ".....hhhhhh.....",
    "...hhhhHHhhhh...",
    "..hhhhHHhhhhhh..",
    "..hhhHHhhhhhhh..",
    "..hhhhhhhhh.hh..",
    "..hhhhhhh...hh..",
    "..hhhhh......h..",
    "..hhhh.......h..",
    "...hh...........",
  ],
  "Short curls": [
    "................",
    "...hh..hh..hh...",
    "..hhhhhhhhhhhh..",
    "..hHHhhhHHhhhh..",
    "..hhhhkhhhhkhh..",
    "..hhkhhhhkhhhh..",
    "..hhhh..hhhhhh..",
    "..hh........hh..",
    "..h..........h..",
  ],
  Mohawk: [
    ".......hh.......",
    "......hhhh......",
    "......hHHh......",
    "......hhhh......",
    ".......hh.......",
    ".......hh.......",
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
    "...q........q...",
    "...qq......qq...",
    "..qPPq....qPPq..",
    "..qqqq....qqqq..",
  ],
  "Bear ears": [
    "...qq......qq...",
    "..qPPq....qPPq..",
    "..qPPq....qPPq..",
    "...qq......qq...",
  ],
  "Hair bow": [
    "................",
    ".........qq..qq.",
    ".........qQqqQq.",
    "..........qrrq..",
    ".........qQqqQq.",
    ".........qq..qq.",
  ],
  "Party hat": [
    ".......oo.......",
    "......qQQq......",
    ".....qqQQqq.....",
    "....rrrrrrrr....",
  ],
};
/** Hats that sit on top of the hair instead of replacing the hair under them. */
const PERCHED_HATS: readonly Hat[] = ["Cat ears", "Party hat", "Bear ears", "Hair bow"];
/** Fixed hat colors. Cap and Beanie follow the top color, Animal ears follow the hair color. */
const HAT_COLORS: Partial<Record<Hat, string>> = {
  Cowboy: "#b98251", Santa: "#cb4855", "Football helmet": "#576eab", "Party hat": "#a572c3", "Hair bow": "#f5abc9",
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
  "Gym tank": { pants: "#69748f", shoes: "#ffffff" },
  "Basketball jersey": { pants: "#69748f", shoes: "#ffffff" },
  "Crop top + shorts": { pants: "#8fa3cf", shoes: "#ffffff" },
  "Bikini top + pants": { pants: "#8fa3cf", shoes: "#ffffff" },
  "Football jersey": { pants: "#69748f", shoes: "#ffffff" },
  "Polka dot shirt": { pants: "#8f89b0", shoes: "#ffffff" },
};

// Include legacy defaults so existing colors remain selectable in the new independent controls.
export const HAT_COLOR_OPTIONS = [...new Set([...TOP_COLORS, ...HAIR_COLORS, ...Object.values(HAT_COLORS)])];
export const BOTTOM_COLORS = [...new Set([...TOP_COLORS, "#ffffff", ...Object.values(OUTFIT_COLORS).map(c => c.pants)])];
export const SHOE_COLORS = [...new Set([...TOP_COLORS, "#ffffff", ...Object.values(OUTFIT_COLORS).map(c => c.shoes)])];
export function getShoeColor(look: Look): string {
  return look.shoeColor ?? OUTFIT_COLORS[look.outfit].shoes;
}
export function getHatColor(look: Look): string {
  return look.hatColor ?? ((look.hat === "Cat ears" || look.hat === "Bear ears") ? look.hairColor : HAT_COLORS[look.hat] ?? look.top);
}
export function getBottomType(look: Look): Bottom {
  return look.bottom ?? (look.outfit === "Dress" ? "Skirt" : ["Tank", "Gym tank", "Basketball jersey", "Crop top + shorts"].includes(look.outfit) ? "Shorts" : "Pants");
}
export function getBottomColor(look: Look): string {
  return look.bottom === "Tighty whities" ? "#ffffff" : look.bottomColor ?? (look.outfit === "Dress" ? look.top : OUTFIT_COLORS[look.outfit].pants);
}

// Lower-body rows start at 19. The long skirt reaches row 23, covering the shoes.
const BOTTOM_ROWS: Record<Bottom, string[]> = {
  Pants: ["....jjjjjjjj....", "....jjj..jjj....", "....jjj..jjj...."],
  Shorts: ["....jjjjjjjj....", "....jjj..jjj....", "....LLL..LLL...."],
  Skirt: ["....dddddddd....", "...dddddddddd...", "..dddddddddddd.."],
  "Long skirt": ["....dddddddd....", "....dddddddd....", "...dddddddddd...", "..dddddddddddd..", ".dddddddddddddd."],
  "Tighty whities": ["....jjjjjjjj....", "....LLjjjjLL....", "....LLL..LLL...."],
};
for (const [bottom, rows] of Object.entries(BOTTOM_ROWS)) check(rows, bottom, "jdL");

/** Rows 13 through 21: original athletic cuts, laid over the shared body before hair. */
const ATHLETIC_ROWS: Partial<Record<Outfit, string[]>> = {
  "Gym tank": [
    "...AAttttttAA...", "..AAttttttttAA..", ".AA.tttttttt.AA.",
    ".AA.tttttttt.AA.", ".AA.tttttttt.AA.", ".AA.tttttttt.AA.",
    "....jjjjjjjj....", "....jjj..jjj....", "....LLL..LLL....",
  ],
  "Football jersey": [
    "...tttiiiittt...", "..itttttttttti..", ".ii.ttiiiitt.ii.",
    ".tt.tttttitt.tt.", ".AA.ttttittt.AA.", ".AA.ttttittt.AA.",
    "....jjjjjjjj....", "....jjj..jjj....", "....jjj..jjj....",
  ],
  "Basketball jersey": [
    "...itiAAAAiti...", "..AAittttttiAA..", ".AA.ittiitti.AA.",
    ".AA.itttitti.AA.", ".AA.itttitti.AA.", ".AA.iiiiiiii.AA.",
    "....ijjjjjji....", "....ijj..jji....", "....LLL..LLL....",
  ],
  "Crop top + shorts": [
    "...tttttttttt...", "..atttttttttta..", ".AA.tttttttt.AA.",
    ".AA.tttttttt.AA.", ".AA.AAAAAAAA.AA.", ".AA.jjjjjjjj.AA.",
    "....jjjjjjjj....", "....jjj..jjj....", "....LLL..LLL....",
  ],
  "Bikini top + pants": [
    "...AAtAAAAtAA...", "..AAAtAAAAtAAA..", ".AA.tttAAttt.AA.",
    ".AA.tttttttt.AA.", ".AA.AAAAAAAA.AA.", ".AA.jjjjjjjj.AA.",
    "....jjjjjjjj....", "....jjj..jjj....", "....jjj..jjj....",
  ],
};
for (const [outfit, rows] of Object.entries(ATHLETIC_ROWS)) check(rows, outfit, "tAaijL");

/** Rows 13 through 21: a boxy burlap sack with a sewn patch, a frayed hem, and bare arms and legs.
    `n` is the darker weave and patch. */
const SACK_ROWS = [
  "...tttttttttt...", "..AttttttttttA..", ".AAtttttttnttAA.",
  ".AAtnnnttttttAA.", ".AAtnnnttttttAA.", ".AAttttttttttAA.",
  "...ttttttnttt...", "...tLtt.ttLtt...", "....LLL..LLL....",
];
check(SACK_ROWS, "potato sack", "tAnL");
const SACK = "#cfb083", SACK_WEAVE = "#b3925f";

// Dunce cap: cream cone, shaded right side, slate D, pink brim. No outlines.
const DUNCE_CAP = fromRows([
  ".....cC.....",
  ".....cC.....",
  "....ccCC....",
  "....ccCC....",
  "...cccCCC...",
  "...cdddCC...",
  "..ccdccdCC..",
  "..ccdccdCC..",
  "..ccdccdCC..",
  ".cccdddcCCC.",
  ".ccccccCCCC.",
  "bbbbbbbbBBBB",
], { c: "#f6f0e2", C: "#e2d8c4", d: "#6878b0", b: "#f2a3b3", B: "#dc8b9d" }, "dunce cap");
const DUNCE_X = 2, DUNCE_BRIM_ROW = 2, DUNCE_RISE = DUNCE_CAP.h - 1 - DUNCE_BRIM_ROW;

export const CROWN = fromRows([
  "y..yy..y",
  "yy.yy.yy",
  "yyyyyyyy",
  "ypybbypy",
  "YYYYYYYY",
], { y: "#f9d65c", Y: "#e3b03f", p: "#f2a3b3", b: "#9fcbea" }, "crown");

/** What a look actually wears. The dunce cap replaces the hat, and the sack replaces the outfit. */
function worn(look: Look): Look {
  if (look.award !== "dunce" || (look.hat === "None" && look.top === SACK && look.outfit === "Tee" && !look.bottom)) return look;
  return { ...look, hat: "None", outfit: "Tee", top: SACK, bottom: undefined, bottomColor: undefined };
}

/** Art that sits above the 24 row sprite: the dunce cone, or the floating crown. Its bottom row
    belongs directly above the sprite's first row. Null for a look without an award. */
export function overhead(look: Look): Grid | null {
  if (look.award === "dunce") {
    const g = blank(W, DUNCE_RISE);
    stamp(g, { ...DUNCE_CAP, h: DUNCE_RISE, cells: DUNCE_CAP.cells.slice(0, DUNCE_RISE) }, DUNCE_X, 0);
    return g;
  }
  if (look.award === "crown") {
    // One empty row between the crown and whatever is on top: hair, or the hat.
    const hatless = materialMap(look)[0].every(k => k === null);
    const g = blank(W, CROWN.h + (hatless ? 0 : 1));
    stamp(g, CROWN, (W - CROWN.w) / 2, 0);
    return g;
  }
  return null;
}
/** Draw a look's overhead art above a sprite whose top left corner is (x, y). Returns its height. */
export function stampOverhead(dst: Grid, look: Look, x: number, y: number, owner?: string | null, layer: Layer = null): number {
  const over = overhead(look);
  if (!over) return 0;
  stamp(dst, over, x, y - over.h, owner, layer);
  return over.h;
}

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

/** What the face and body show. Fed picks the face, Clean decides whether mud spots show. */
export interface Expression { face: Face; muddy: boolean }
export const NEUTRAL: Expression = { face: "smile", muddy: false };
export interface CharOpts { tomatoed?: boolean; face?: Face; muddy?: boolean; blink?: boolean }

/** Material map for a look + expression. Exported for tests. */
export function materialMap(look: Look, expr: Expression = NEUTRAL, blink = false): (string | null)[][] {
  look = worn(look);
  const M: (string | null)[][] = BODY.map(r => [...r].map(ch => (ch === "." ? null : ch)));
  const set = (x: number, y: number, v: string | null) => { if (x >= 0 && y >= 0 && x < W && y < H) M[y][x] = v; };
  const is = (x: number, y: number, v: string) => x >= 0 && y >= 0 && x < W && y < H && M[y][x] === v;
  const of = look.outfit;

  // outfits
  if (of === "Jacket") for (let y = 13; y <= 18; y++) { set(7, y, "i"); set(8, y, "i"); }
  const stripes = of === "Vertical stripe" || of === "Horizontal stripe";
  if (of === "Tee" || of === "Polka dot shirt" || of === "Dress" || stripes) for (let y = 16; y <= 18; y++) for (const x of [1, 2, 13, 14]) if (is(x, y, "a") || is(x, y, "A")) set(x, y, "A");
  if (stripes) {
    // Stripes recolor shirt and sleeve cells: every other column, or two rows across.
    for (let y = 13; y <= 18; y++) for (let x = 1; x <= 14; x++) {
      const on = of === "Vertical stripe" ? x % 2 === 0 : y === 14 || y === 17;
      if (on && (is(x, y, "t") || is(x, y, "a"))) set(x, y, "S");
    }
  }
  if (of === "Polka dot shirt") {
    for (const [x, y] of [[5, 14], [9, 14], [7, 16], [11, 16], [5, 18], [9, 18]]) set(x, y, "S");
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

  ATHLETIC_ROWS[of]?.forEach((row, i) => [...row].forEach((key, x) => set(x, 13 + i, key === "." ? null : key)));


  if (look.bottom) {
    BOTTOM_ROWS[look.bottom].forEach((row, i) => [...row].forEach((key, x) => set(x, 19 + i, key === "." ? null : key)));
    // Cropped tops expose the waist; briefs sit below that bare midriff.
    if (look.bottom === "Tighty whities") for (let x = 4; x <= 11; x++) if (is(x, 18, "j")) set(x, 18, "A");
  }

  if (look.award === "dunce") SACK_ROWS.forEach((row, i) => [...row].forEach((key, x) => set(x, 13 + i, key === "." ? null : key)));

  // hair (z only fills empty cells, so back hair stays behind clothes and arms), then hat over it
  HAIR[look.hair].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "z" ? M[y][x] === null : ch !== ".") set(x, y, ch); }));
  const hat = HAT_ROWS[look.hat];
  if (hat.length) {
    // Most hats replace hair above the brim; ears, bows, and party hats perch on top.
    if (!PERCHED_HATS.includes(look.hat)) {
      for (let y = 0; y < hat.length - 1; y++) for (let x = 0; x < W; x++) if (M[y][x] && "hHkwWzv".includes(M[y][x]!)) set(x, y, null);
    }
    hat.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") set(x, y, ch); }));
  }
  // facial hair: bare skin only, so hats and hair stay on top of it
  FACIAL[look.facialHair ?? "None"].forEach((r, i) => [...r].forEach((ch, x) => {
    if (ch !== "." && is(x, FACIAL_Y + i, "s")) set(x, FACIAL_Y + i, ch);
  }));

  // The emo fringe covers the left eye and brow, including during blinks.
  const setFace = (x: number, y: number, key: string) => {
    if (look.hair === "Short emo" && M[y][x] && "hHkwWzv".includes(M[y][x]!)) return;
    set(x, y, key);
  };
  // Original expressions. Healthy states share the small pink mouth.
  if (!blink) { setFace(5, 8, "e"); setFace(10, 8, "e"); }
  if (expr.face === "frown") {
    setFace(4, 6, "e"); setFace(5, 7, "e"); setFace(11, 6, "e"); setFace(10, 7, "e");
    setFace(4, 9, "x"); setFace(11, 9, "x");
    setFace(7, 10, "e"); setFace(8, 10, "e"); setFace(6, 11, "e"); setFace(9, 11, "e");
  } else if (expr.face === "flat") {
    setFace(4, 7, "e"); setFace(11, 7, "e");
    setFace(7, 10, "m"); setFace(8, 10, "m"); setFace(7, 11, "m"); setFace(8, 11, "m");
  } else {
    setFace(4, 9, "p"); setFace(11, 9, "p");
    setFace(7, 10, "m"); setFace(8, 10, "m");
  }

  // mud spots when Clean is low
  if (expr.muddy) {
    for (const [x, y, k] of [[6, 15, "u"], [7, 16, "U"], [10, 17, "u"], [11, 16, "U"], [5, 20, "u"], [10, 21, "u"], [4, 23, "u"], [11, 22, "u"], [3, 9, "u"], [12, 10, "u"]] as const) {
      if (M[y][x] && !"eHmpx".includes(M[y][x]!)) set(x, y, k);
    }
  }
  return M;
}

export function character(look: Look, opts: CharOpts = {}): Grid {
  look = worn(look);
  const { face = "smile", muddy = false, blink = false } = opts;
  const K = materialMap(look, { face, muddy }, blink);
  const top = look.top, hair = look.hairColor, skin = look.skin;
  const shoeC = getShoeColor(look);
  const sleeve = mix(top, loOf(top), 0.55);
  const hatC = getHatColor(look);
  const bottomC = getBottomColor(look);
  const hatBand = look.hat === "Cap" ? loOf(loOf(hatC)) : look.hat === "Beanie" ? mix(hatC, "#ffffff", 0.45) : loOf(hatC);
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
    d: { mid: bottomC, lo: loOf(bottomC), band: 2 },
    j: { mid: bottomC, lo: loOf(bottomC), under: "tidb" },
    f: look.shoes === false ? skinRamp : { mid: shoeC, lo: shoeC === "#ffffff" ? "#dcd7ea" : loOf(shoeC) },
    b: { mid: "#8fd0c4", lo: "#72b8ab" }, B: { mid: "#f0c27a", lo: "#d9a75e" },
    q: { mid: hatC, lo: loOf(hatC) }, r: hatBand,
    Q: mix(hatC, "#ffffff", 0.38), o: "#ffffff", P: mix(hatC, "#ffb9b7", 0.6),
    u: "#9b7457", U: "#7d5b42", n: SACK_WEAVE,
  };
  const cells = shade(K, ramps);
  if (look.award === "dunce") {
    // The brim sits on the crown of the head. Hair above it is tucked under the cone.
    for (let y = 0; y < DUNCE_BRIM_ROW; y++) for (let x = DUNCE_X; x < DUNCE_X + DUNCE_CAP.w; x++) cells[y][x] = null;
    for (let y = 0; y <= DUNCE_BRIM_ROW; y++) DUNCE_CAP.cells[DUNCE_RISE + y].forEach((c, x) => { if (c) cells[y][DUNCE_X + x] = c; });
  }
  if (opts.tomatoed) {
    for (const [x, y] of [[4, 4], [5, 4], [4, 5], [3, 6], [4, 7], [11, 9], [12, 9], [11, 10], [7, 14], [8, 14], [6, 15], [7, 15], [8, 15], [9, 15], [8, 16], [8, 17], [5, 18]]) {
      if (cells[y][x]) cells[y][x] = y % 3 ? "#ed6253" : "#ba4445";
    }
  }
  return { w: W, h: H, cells };
}
