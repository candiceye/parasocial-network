/* Pixel art for the top bar and the ward badge: a cloud for the profile badge, a little
   stone platform for the ward, round buttons with a real gear and a refresh arrow.
   Cloud and platform are drawn to fit their box, one cell = 2 px, so every cell stays
   one solid color. Colors are set per time of day (not tinted afterwards). */
import { blank, fromRows, stamp, type Grid } from "./grid";
import type { Phase } from "../../shared/time";

export interface HudTheme {
  ink: string; ink2: string;
  block: string;
  cloud: string; cloudHi: string; cloudShade: string; cloudLine: string;
  platTop: string; platHi: string; platLip: string; platLipDark: string; platLine: string; grass: string; grass2: string;
}

export const HUD: Record<Phase, HudTheme> = {
  day: { block: "#fffaf0", ink: "#2b2540", ink2: "#58516a", cloud: "#ffffff", cloudHi: "#ffffff", cloudShade: "#d9e6f5", cloudLine: "#a9c1e2",
    platTop: "#efe6d6", platHi: "#fbf6ea", platLip: "#c19a72", platLipDark: "#a07c5c", platLine: "#6b4a30", grass: "#addb96", grass2: "#98cc84" },
  sunrise: { block: "#f8e6e3", ink: "#2b2540", ink2: "#58516a", cloud: "#fff5f3", cloudHi: "#ffffff", cloudShade: "#f6d3dc", cloudLine: "#d99fb7",
    platTop: "#f3e1d8", platHi: "#fff1ea", platLip: "#c9967a", platLipDark: "#a67862", platLine: "#6b4a30", grass: "#b9d9a0", grass2: "#a4cb8c" },
  afternoon: { block: "#f8ecd2", ink: "#2b2540", ink2: "#58516a", cloud: "#fff8e8", cloudHi: "#ffffff", cloudShade: "#f6dfb4", cloudLine: "#dfae6c",
    platTop: "#f1e3c6", platHi: "#fcf1d6", platLip: "#c4965a", platLipDark: "#a2793f", platLine: "#6b4a30", grass: "#b6d88e", grass2: "#a2c97a" },
  night: { block: "#2c3262", ink: "#ece9fa", ink2: "#d2d5ef", cloud: "#555d9e", cloudHi: "#7079b8", cloudShade: "#444b88", cloudLine: "#2a3068",
    platTop: "#4c5391", platHi: "#6169a6", platLip: "#6a5575", platLipDark: "#4e3f5a", platLine: "#1a1740", grass: "#4a7d68", grass2: "#3f6e5c" },
};

function hash(a: number, b: number) { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

type Mask = boolean[][];
const mask = (w: number, h: number): Mask => Array.from({ length: h }, () => Array<boolean>(w).fill(false));
const inb = (m: Mask, x: number, y: number) => y >= 0 && y < m.length && x >= 0 && x < m[0].length;
function disc(m: Mask, cx: number, cy: number, r: number) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
    if (inb(m, x, y) && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) m[y][x] = true;
}
function rectM(m: Mask, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (inb(m, x, y)) m[y][x] = true;
}
const solid = (m: Mask, x: number, y: number) => inb(m, x, y) && m[y][x];
const isEdge = (m: Mask, x: number, y: number) => !solid(m, x + 1, y) || !solid(m, x - 1, y) || !solid(m, x, y + 1) || !solid(m, x, y - 1);

/** A soft pixel cloud that fits a w x h cell box: bumpy top, gentle bottom, rounded ends. */
export function cloudGrid(w: number, h: number, t: HudTheme): Grid {
  const g = blank(w, h, null);
  const m = mask(w, h);
  const top = Math.min(10, Math.floor(h * 0.3)), bot = Math.min(5, Math.floor(h * 0.14));
  const by0 = top, by1 = h - bot, capR = Math.max(4, (by1 - by0) / 2 + 1), capY = (by0 + by1) / 2;
  const x0 = Math.ceil(capR) + 1, x1 = w - Math.ceil(capR) - 1;
  rectM(m, x0, by0, x1, by1);
  disc(m, capR + 1, capY, capR); disc(m, w - capR - 1, capY, capR);
  // bumps on top
  for (let x = x0, i = 0; x < x1 + 4; i++) {
    const r = 5 + Math.floor(hash(i, 5) * 4);   // 5..8: big, clear puffs
    disc(m, x, by0 + 2, Math.min(r, by0 + 2));
    x += Math.round(r * 1.35 + hash(i, 9) * 2);
  }
  // small scallops along the bottom
  for (let x = x0 + 2, i = 0; x < x1; i++) {
    const r = 3 + Math.floor(hash(i, 17) * 3);  // 3..5
    disc(m, x, by1 - 1, Math.min(r, bot));
    x += Math.round(r * 1.5 + hash(i, 21) * 2);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y][x]) continue;
    if (isEdge(m, x, y)) { g.cells[y][x] = t.cloudLine; continue; }
    // shade where the edge is within two cells below, highlight where it is within two cells above-left
    const below = !solid(m, x, y + 2) || isEdge(m, x, y + 1) && !solid(m, x, y + 2);
    const above = isEdge(m, x, y - 1) || isEdge(m, x - 1, y - 1);
    g.cells[y][x] = below ? t.cloudShade : above ? t.cloudHi : t.cloud;
  }
  return g;
}

/** A little stone platform: grassy back edge, stone top, a brown front lip with rounded corners. */
export function platformGrid(w: number, h: number, t: HudTheme): Grid {
  const g = blank(w, h, null);
  const lip = 6;
  const m = mask(w, h);
  rectM(m, 0, 0, w, h);
  for (const [cx, cy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) { const sx = cx === 0 ? 1 : -1, sy = cy === 0 ? 1 : -1; m[cy][cx] = false; m[cy][cx + sx] = false; m[cy + sy][cx] = false; }
  const faceBottom = h - lip;                       // first row of the front lip
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y][x]) continue;
    if (isEdge(m, x, y)) { g.cells[y][x] = t.platLine; continue; }
    if (y >= faceBottom) { g.cells[y][x] = y >= faceBottom + 3 ? t.platLipDark : t.platLip; continue; }
    if (y === faceBottom - 1) { g.cells[y][x] = t.platLine; continue; }  // seam between top and lip
    // stone top with grass along the back edge
    const turf = y <= 2 || (y === 3 && hash(x, 3) < 0.55);
    g.cells[y][x] = turf ? (hash(x, y) < 0.35 ? t.grass2 : t.grass) : (y === 4 ? t.platHi : t.platTop);
  }
  // a few tufts poking above the back edge would leave the box; add stone specks instead
  for (let i = 0; i < Math.floor(w / 9); i++) { const x = 4 + Math.floor(hash(i, 41) * (w - 8)), y = 6 + Math.floor(hash(i, 43) * Math.max(1, faceBottom - 9)); if (g.cells[y]?.[x] === t.platTop) g.cells[y][x] = t.platHi; }
  return g;
}

const ICON_GEAR = [".....oo.....", "..o..oo..o..", ".oooooooooo.", "..oooooooo..", "..ooo..ooo..", "oooo....oooo", "oooo....oooo", "..ooo..ooo..", "..oooooooo..", ".oooooooooo.", "..o..oo..o..", ".....oo....."];
const ICON_REFRESH = ["....oooo....", "..ooooooo...", ".ooo...ooo..", ".oo....oo...", "oo.....o....", "oo........oo", "oo........oo", "oo........oo", ".oo......oo.", ".ooo....ooo.", "..oooooooo..", "....oooo...."];
/** A little speaker (12 x 12). On: two sound waves. Off: a cross where the waves were. */
function speakerRows(on: boolean): string[] {
  const g = Array.from({ length: 12 }, () => Array<string>(12).fill("."));
  const put = (x: number, y: number) => { g[y][x] = "o"; };
  for (let y = 4; y <= 7; y++) for (let x = 0; x <= 2; x++) put(x, y);        // body
  for (let y = 3; y <= 8; y++) put(3, y);                                      // cone
  for (let y = 2; y <= 9; y++) put(4, y);
  for (let y = 1; y <= 10; y++) put(5, y);
  if (on) {
    for (const [x, y] of [[7, 4], [8, 5], [8, 6], [7, 7], [9, 2], [10, 3], [10, 4], [10, 5], [10, 6], [10, 7], [10, 8], [9, 9]]) put(x, y);
  } else {
    for (let i = 0; i < 4; i++) { put(7 + i, 4 + i); put(10 - i, 4 + i); }
  }
  return g.map(r => r.join(""));
}
export const HUD_ICONS = { gear: ICON_GEAR, refresh: ICON_REFRESH, soundOn: speakerRows(true), soundOff: speakerRows(false) } as const;

/** A round 20 x 20 button with a soft bevel and a 12 x 12 icon in the middle. */
export function roundButtonGrid(icon: keyof typeof HUD_ICONS | Grid, t: HudTheme): Grid {
  const N = 20, g = blank(N, N, null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2);
    if (d > N / 2) continue;
    if (d > N / 2 - 1) { g.cells[y][x] = t.cloudLine; continue; }
    const shade = (x + y) > N + 3 && d > N / 2 - 3.2, hi = (x + y) < N - 7 && d > N / 2 - 3.2;
    g.cells[y][x] = shade ? t.cloudShade : hi ? t.cloudHi : t.cloud;
  }
  const art = typeof icon === "string" ? fromRows(HUD_ICONS[icon].map(r => r), { o: t.ink }, `hud ${icon}`) : icon;
  stamp(g, art, Math.floor((N - art.w) / 2), Math.floor((N - art.h) / 2));
  return g;
}
