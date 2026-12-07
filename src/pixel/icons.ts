/* 8 x 8 pixel icons, checkboxes, day dots and the app icon. */
import { blank, fromRows, stamp, type Grid } from "./grid";

import { mix } from "./color";
import { character } from "./character";

export const INK = "#2b2540";
const ICONS: Record<string, string[]> = {
  hanger: [".....oo.....", "....o..o....", ".......o....", "......o.....", ".....oo.....", "...oo..oo...", ".oo......oo.", "o..........o", ".oooooooooo."],
  back: ["...oo...", "..oo....", ".oo.....", "oooooooo", "oooooooo", ".oo.....", "..oo....", "...oo..."],
  chevronLeft: ["...oo.", "..oo..", ".oo...", "oo....", ".oo...", "..oo..", "...oo."],
  chevronRight: [".oo...", "..oo..", "...oo.", "....oo", "...oo.", "..oo..", ".oo..."],
  taskDot: ["........", "..oooo..", ".oooooo.", ".oooooo.", ".oooooo.", ".oooooo.", "..oooo..", "........"],
  walk: ["...oo...", "...oo...", "..oooo..", ".o.oo.o.", "...oo...", "..o..o..", "..o...o.", ".o....o."],
  run: ["....oo..", "....oo..", "..oooo.o", ".o.oo...", "...ooo..", "..o...o.", ".o.....o", "o......."],
  lift: ["........", "o......o", "oooooooo", "o..oo..o", "...oo...", "..oooo..", "..o..o..", "..o..o.."],
  yoga: ["...oo...", "...oo...", "o.oooo.o", ".o.oo.o.", "...oo...", "...oo...", "..o..o..", "oo....oo"],
  book: ["........", ".oo..oo.", "o..oo..o", "o..oo..o", "o..oo..o", "o..oo..o", ".oooooo.", "........"],
  pen: ["......oo", ".....o.o", "....o.o.", "...o.o..", "..o.o...", ".oo.....", ".o......", "o......."],
  drop: ["...o....", "...o....", "..ooo...", ".ooooo..", ".ooooo..", ".ooooo..", "..ooo...", "........"],
  moon: ["..ooo...", ".oo.....", "oo......", "oo......", "oo......", ".oo...o.", "..ooooo.", "........"],
  dots: ["...oo...", "...oo...", "........", "...oo...", "...oo...", "........", "...oo...", "...oo..."],
  plus: ["........", "...oo...", "...oo...", ".oooooo.", ".oooooo.", "...oo...", "...oo...", "........"],
  star: ["...oo...", "...oo...", "oooooooo", ".oooooo.", "..oooo..", ".oo..oo.", ".o....o.", "........"],
  bell: ["...oo...", "..oooo..", ".oooooo.", ".oooooo.", ".oooooo.", "oooooooo", "........", "...oo..."],
  note: ["....oooo", "....o..o", "....o..o", "....o..o", "..ooo.oo", ".oooooooo".slice(0, 8), ".ooo....", "........"],
  speaker: ["...o....", "..oo..o.", "oooo.o..", "oooo.o.o", "oooo.o.o", "oooo.o..", "..oo..o.", "...o...."],
  home: ["...oo...", "..oooo..", ".oooooo.", "oooooooo", ".o....o.", ".o.oo.o.", ".o.oo.o.", ".oooooo."],
  refresh: ["..oooo.o", ".oo..ooo", ".o...ooo", ".....ooo", "ooo.....", "ooo...o.", "ooo..oo.", "o.oooo.."],
  gear: ["...oo...", ".o.oo.o.", "..oooo..", "ooo..ooo", "ooo..ooo", "..oooo..", ".o.oo.o.", "...oo..."],
  x: ["oo....oo", "ooo..ooo", ".oooooo.", "..oooo..", "..oooo..", ".oooooo.", "ooo..ooo", "oo....oo"],
  share: ["......o.", ".....ooo", "....o.o.", "...o..o.", "o.o...o.", "o.....o.", "o.....o.", "ooooooo."],
  phone: [".oooooo.", ".o....o.", ".o....o.", ".o....o.", ".o....o.", ".o....o.", ".oooooo.", ".ooo.oo."],
  check: ["........", ".......o", "......oo", "o....oo.", "oo..oo..", ".oooo...", "..oo....", "........"],
};
export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS);
export const icon = (k: string, color = INK): Grid => fromRows(ICONS[k] || ICONS.star, { o: color }, `icon ${k}`);

export const CLOTHES_HANGER = fromRows([
  ".....pp.....",
  "....p..p....",
  ".......p....",
  "......p.....",
  ".....pp.....",
  "...pppppp...",
  ".pppp..pppp.",
  "pp........pp",
  "pppppppppppp",
  ".pppppppppp.",
], { p: "#df80a9" }, "clothes hanger");

export const HISTORY_SCROLL = fromRows([
  "..bbbbbbbb..",
  ".bppppppppb.",
  ".bhhhhhhhpb.",
  "..bppppppb..",
  "..bpiiiipb..",
  "..bppppppb..",
  "..bpiiippb..",
  "..bppppppb..",
  ".bppppppppb.",
  ".bhhhhhhhpb.",
  "..bbbbbbbb..",
], { b: "#ae7945", p: "#f5d895", h: "#fff1c9", i: "#8b6347" }, "history scroll");

/** Ranking button: a gold crown with the same brown edge as the History scroll. */
export const HUD_CROWN = fromRows([
  ".b....bb....b.",
  "byb..byyb..byb",
  "byyb.byyb.byyb",
  "byyybyyyybyyyb",
  "bhhhhhhhhhhhhb",
  "byyyyyyyyyyyyb",
  "byypyyccyypyyb",
  "byyyyyyyyyyyyb",
  "bddddddddddddb",
  ".bbbbbbbbbbbb.",
], { b: "#ae7945", y: "#f9d65c", h: "#fff1c9", d: "#e3b03f", p: "#f2a3b3", c: "#9fcbea" }, "hud crown");

export const HISTORY_BOOK = fromRows([
  "..ddddddddd.",
  ".dpppppppppd",
  ".dvsllllllpd",
  ".dvsllllllpd",
  ".dvspppppppd",
  ".dvspppppppd",
  ".dvspppppppd",
  ".dvvvvvvvvvd",
  ".dllllllllld",
  "..ddddddyydd",
  "........yy..",
], { d: "#594774", v: "#977abd", p: "#c8afe3", s: "#e7d5f7", l: "#fff1d5", y: "#e8935e" }, "history book");

export const SHOP = fromRows([
  "...rrrrrrrrrr...",
  "..rrwwrrwwrrww..",
  ".rrrwwrrwwrrwww.",
  ".rrrwwrrwwrrwww.",
  "..bbbbbbbbbbbb..",
  "..bggggbbblllb..",
  "..bggggbbblllb..",
  "..bbbbbbbblllb..",
  ".bbbbbbbbbbbbbb.",
], { r: "#d96a66", w: "#fff0ca", b: "#805847", g: "#a4d4ce", l: "#d6ac82" }, "shop");

export const DOLLAR_BILL = fromRows([
  ".dddddddddddddd.",
  "dmmllllmllllmmmd",
  "dmlllmdddllllmmd",
  "dllmlldllllmllld",
  "dllmllmdmllmllld",
  "dllmlllldllmllld",
  "dmmllldddmlllmmd",
  "dmmmlllmllllmmmd",
  ".dddddddddddddd.",
], { d: "#305f4c", m: "#81bc88", l: "#c9e7a4" }, "dollar bill");

/** Top bar icons: every HUD tool is drawn on a 12 x 12 grid so they all fill the same 36 px box at 3x. */
export const HUD_SHOP = fromRows([
  ".rrrrrrrrrr.",
  "rrwwrrrrwwrr",
  "rrwwrrrrwwrr",
  "rrwwrrrrwwrr",
  ".bbbbbbbbbb.",
  ".bggggbbllb.",
  ".bggggbbllb.",
  ".bggggbbllb.",
  ".bbbbbbbllb.",
  ".bbbbbbbbbb.",
  "bbbbbbbbbbbb",
  "............",
], { r: "#d96a66", w: "#fff0ca", b: "#805847", g: "#a4d4ce", l: "#d6ac82" }, "shop");
/** Shop and its attention sparkles share one grid, with no box around the button. */
export function shopWithSparkles(frame: number): Grid {
  const g = blank(22, 18);
  stamp(g, HUD_SHOP, 5, 3);
  const stars = [
    fromRows(["..g..", "..g..", "ggwgg", "..g..", "..g.."], { g: "#f6c25b", w: "#fff4ba" }, "shop sparkle"),
    fromRows([".g.", "gwg", ".g."], { g: "#f6c25b", w: "#fff4ba" }, "shop glint"),
  ];
  const cycle = Math.floor(frame / 3) % 3;
  for (const [i, [x, y]] of [[2, 3], [19, 2], [19, 13], [2, 15]].entries()) {
    const star = stars[(i + cycle) % 2];
    stamp(g, star, x - Math.floor(star.w / 2), y - Math.floor(star.h / 2));
  }
  return g;
}
/** Rotate a grid by sampling each output cell's center (nearest neighbor: every cell stays one solid color). */
export function rotateGrid(src: Grid, deg: number, N: number): Grid {
  const g = blank(N, N, null);
  const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2;
    const sx = dx * ca + dy * sa + src.w / 2, sy = -dx * sa + dy * ca + src.h / 2;
    const ix = Math.floor(sx), iy = Math.floor(sy);
    if (ix >= 0 && iy >= 0 && ix < src.w && iy < src.h) g.cells[y][x] = src.cells[iy][ix];
  }
  return g;
}
/** The same dollar bill as the BUX shower, turned about 40 degrees so it fits the square HUD box (18 x 18 cells at 2x). */
export const HUD_BUX = rotateGrid(DOLLAR_BILL, -40, 18);

/** White tick on a green pixel circle for completed tasks. */
export const TASK_COMPLETE = (() => {
  const g = fromRows([
    "....gggg....", "..gggggggg..", ".gggggggggg.", ".gggggggggg.",
    "gggggggggggg", "gggggggggggg", "gggggggggggg", "gggggggggggg",
    ".gggggggggg.", ".gggggggggg.", "..gggggggg..", "....gggg....",
  ], { g: "#7fbf73" });
  stamp(g, icon("check", "#ffffff"), 2, 2);
  return g;
})();

/** The same circle as TASK_COMPLETE, empty and in one quiet color, for a task not checked off yet. */
export function taskEmpty(color: string): Grid {
  return fromRows([
    "....gggg....", "..gggggggg..", ".gggggggggg.", ".gggggggggg.",
    "gggggggggggg", "gggggggggggg", "gggggggggggg", "gggggggggggg",
    ".gggggggggg.", ".gggggggggg.", "..gggggggg..", "....gggg....",
  ], { g: color });
}

export function checkbox(on: boolean, empty = "#fffaf0"): Grid {
  const g = blank(9, 9);
  for (let k = 0; k < 9; k++) { g.cells[0][k] = INK; g.cells[8][k] = INK; g.cells[k][0] = INK; g.cells[k][8] = INK; }
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) g.cells[y][x] = on ? "#7fbf73" : empty;
  if (on) for (const [x, y] of [[2, 4], [3, 5], [4, 6], [5, 5], [6, 4], [6, 3], [7, 2], [3, 4], [4, 5], [5, 4]]) g.cells[y][x] = "#ffffff";
  return g;
}

/** Same 27px task checkbox, with a lighter two-pixel outline. Render at 1x. */
export function taskCheckbox(on: boolean, empty = "#fffaf0", emphasized = true, ink = INK): Grid {
  const source = checkbox(on, empty), g = blank(27, 27);
  for (let y = 0; y < 27; y++) for (let x = 0; x < 27; x++) {
    const edge = x < 2 || y < 2 || x >= 25 || y >= 25;
    const inner = x >= 3 && y >= 3 && x < 24 && y < 24;
    const color = edge ? ink : inner ? source.cells[Math.floor(y / 3)][Math.floor(x / 3)]! : on ? "#7fbf73" : empty;
    g.cells[y][x] = emphasized ? color : mix(color, empty, 0.62);
  }
  return g;
}

/** One square per day: f = full, p = partial, x = zero, t = today (empty), . = future. */
export function dayRow(states: string, size = 6, gap = 2): Grid {
  const n = states.length;
  const g = blank(n * (size + gap) - gap, size);
  [...states].forEach((s, i) => {
    const x0 = i * (size + gap);
    const fill = s === "f" ? "#7fbf73" : s === "p" ? "#f6c25b" : s === "x" ? "#ef6b7f" : null;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      if (fill) g.cells[y][x0 + x] = fill;
      else if (edge) g.cells[y][x0 + x] = s === "t" ? INK : "#cfc6de";
    }
  });
  return g;
}

/* Clean and Fed meters: a small icon, then three segments. Drawn at 1 cell = 1 art pixel and shown at 2x or 3x.
   The empty track recolors per time of day so it reads on every sheet surface. */
export const BOWL = fromRows([
  "..........",
  "..y.y.y...",
  ".yyyyyyyy.",
  "rrrrrrrrrr",
  "rhrrrrrrrr",
  ".rrrrrrrr.",
  "..rrrrrr..",
  "..dddddd..",
], { y: "#f2b84b", r: "#e9746a", h: "#f6a39b", d: "#b5524f" }, "bowl");
export const BUBBLE = fromRows([
  "...bbbb...",
  "..bssffb..",
  ".bsfffffb.",
  ".bsfffffb.",
  ".bffffffb.",
  ".bffffffb.",
  "..bffffb..",
  "...bbbb...",
], { b: "#4fb0e0", f: "#bfe9fb", s: "#ffffff" }, "bubble");

export interface MeterTheme { empty: string; emptyEdge: string }
export const METER_THEMES: Record<"sunrise" | "day" | "afternoon" | "night", MeterTheme> = {
  day: { empty: "#e4dac6", emptyEdge: "#c9bda3" },
  sunrise: { empty: "#edcfcc", emptyEdge: "#d6aeae" },
  afternoon: { empty: "#eddba9", emptyEdge: "#d6bd82" },
  night: { empty: "#242a55", emptyEdge: "#6a73b8" },
};
export function currentMeterTheme(): MeterTheme {
  const phase = typeof document === "undefined" ? undefined : document.documentElement.dataset.phase;
  return METER_THEMES[phase as keyof typeof METER_THEMES] ?? METER_THEMES.day;
}
const METER_COLORS = { clean: { mid: "#4fb8ea", hi: "#a9e4fb" }, fed: { mid: "#f1a247", hi: "#fbd292" } };
const SEGMENT = 7, GAP = 1, ICON_W = 10;
export const METER_W = ICON_W + 2 + 3 * SEGMENT + 2 * GAP, METER_H = 8;

/** The icon and three segments for one meter (0 to 3 filled). */
export function meterGrid(kind: "clean" | "fed", value: number, theme: MeterTheme = currentMeterTheme(), thin = false): Grid {
  const g = blank(METER_W, METER_H);
  stamp(g, kind === "fed" ? BOWL : BUBBLE, 0, 0);
  const c = METER_COLORS[kind];
  for (let i = 0; i < 3; i++) {
    const x0 = ICON_W + 2 + i * (SEGMENT + GAP), on = i < value;
    const height = thin ? 4 : METER_H, top = thin ? 2 : 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < SEGMENT; x++) {
      const corner = (x === 0 || x === SEGMENT - 1) && (y === 0 || y === height - 1);
      if (corner) continue;
      const edge = x === 0 || x === SEGMENT - 1 || y === 0 || y === height - 1;
      g.cells[y + top][x0 + x] = on ? (y <= (thin ? 0 : 1) ? c.hi : c.mid) : edge ? theme.emptyEdge : theme.empty;
    }
  }
  return g;
}

/** Three separate pixel segments, without an icon. */
export function meterPillGrid(kind: "clean" | "fed", value: number, theme: MeterTheme = currentMeterTheme()): Grid {
  const width = 48, height = 6, g = blank(width, height);
  const segment = 14, gap = 3;
  const c = METER_COLORS[kind];
  for (let i = 0; i < 3; i++) for (let y = 0; y < height; y++) {
    const inset = y === 0 || y === height - 1 ? 1 : 0;
    for (let x = inset; x < segment - inset; x++) {
      g.cells[y][i * (segment + gap) + x] = i < value ? (y === 0 ? c.hi : c.mid) : theme.empty;
    }
  }
  return g;
}

/** Shared green-beanie portrait, cropped at the upper torso on a 20 x 20 grid. */
export function appIcon(): Grid {
  const g = blank(20, 20, "#f6c25b");   // the primary button yellow
  stamp(g, character({
    hair: "Spiky", hairColor: "#ad557c", hat: "Beanie", facialHair: "None",
    skin: "#f9dcc4", outfit: "Vertical stripe", top: "#a5d8a4", bag: false,
  }), 2, 2);
  // The sprite's side shading looks like smudges at icon size, so each shade becomes its base color.
  const FLAT: Record<string, string> = { "#c2c5b8": "#e6edd5", "#8fb491": "#a5d8a4", "#99c49a": "#a5d8a4", "#86a48a": "#a5d8a4", "#ebc6b0": "#f9dcc4", "#954d72": "#ad557c" };
  for (const row of g.cells) for (let x = 0; x < row.length; x++) { const c = row[x]; if (c && FLAT[c]) row[x] = FLAT[c]; }
  return g;
}

/** A square avatar crop: a character's head and shoulders on a tile color. */
export function headCrop(char: Grid, bg = "#efe6d4", rows = 16): Grid {
  const g = blank(char.w, rows, bg);
  for (let y = 0; y < rows; y++) for (let x = 0; x < char.w; x++) if (char.cells[y][x]) g.cells[y][x] = char.cells[y][x];
  return g;
}

export { fromRows };

export const INVENTORY_SACK = fromRows([
  "...hh..hh...",
  "...shhhhs...",
  "....ssss....",
  "...tttttt...",
  "....thsst...",
  "...hhhssss..",
  "..hhlhhssss.",
  ".hhlhhhssssd",
  ".hhhhhsssssd",
  ".shhhssssssd",
  "..sssssssdd.",
  "...ddddddd..",
], { h: "#dda567", l: "#f6cf91", s: "#bf8458", d: "#9b674e", t: "#82654c" }, "inventory sack");
