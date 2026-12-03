/* Painted Lady homes: tall Victorian row houses with a steep front gable, a bay window, a stoop
   and trim painted in several colors. Drawn on the same iso grid as the plain homes, one solid
   cell color at a time (polygons are rasterized by testing each cell center). */
import { fillPoly, type Grid, type Pt } from "./grid";
import { mul, mix } from "./color";

export interface LadyPalette { body: string; trim: string; accent: string; roof: string }

/** Twelve houses, each painted in its own set of colors (pastel versions of the real SF palettes). */
export const LADIES: LadyPalette[] = [
  { body: "#9cc5a8", trim: "#fbf4e4", accent: "#e8806f", roof: "#7c86ad" },
  { body: "#eeb1c0", trim: "#fffaf0", accent: "#4f9d9a", roof: "#8a7aa6" },
  { body: "#f2d98c", trim: "#fffaf0", accent: "#c4684f", roof: "#7f9aa8" },
  { body: "#a8c8ea", trim: "#fbf4e4", accent: "#e2b24f", roof: "#9a7e92" },
  { body: "#cdbdea", trim: "#fffaf5", accent: "#e68aa5", roof: "#7c9a8a" },
  { body: "#f5c6a0", trim: "#fbf4e4", accent: "#6aa88e", roof: "#8b7f9e" },
  { body: "#a9dccf", trim: "#fffaf0", accent: "#d9728f", roof: "#6f87a8" },
  { body: "#efe3c6", trim: "#ffffff", accent: "#5b8bc9", roof: "#a8786f" },
  { body: "#e8aa9d", trim: "#fbf4e4", accent: "#5ca3b5", roof: "#7a7f9e" },
  { body: "#b9d98f", trim: "#fffaf0", accent: "#b872a8", roof: "#81909e" },
  { body: "#e9c27a", trim: "#fff7e8", accent: "#7aa0d4", roof: "#a07a8c" },
  { body: "#9fc7d6", trim: "#fbf4e4", accent: "#e98f6f", roof: "#8d7ea3" },
];
/** Wall height to the eave (cells). 46 gives two floors, 56 or more gives three. */
export const LADY_HEIGHTS = [50, 58, 52, 58, 50, 58, 52, 58, 50, 58, 52, 58];

export interface LadyArgs {
  g: Grid; T: Pt; Rr: Pt; B: Pt; Lp: Pt;
  face: "i" | "j"; h: number; pal: LadyPalette; who: string;
  lit: (n: number) => boolean;
  plaque?: boolean;
}

type Axis = "i" | "j";
const W = 20;          // width of a wall, in cells
const RH = 16;         // gable rise above the eave
const FLOOR = 16;      // floor to floor
const WIN0 = 6;        // bottom of the first window row

const shade = (c: string) => mix(mul(c, 0.92), "#9a82b8", 0.08);
const topOf = (c: string) => mix(c, "#ffffff", 0.25);
/** Walls facing +j (left of the corner) are lit; walls facing +i are in shade. */
const sh = (c: string, axis: Axis) => (axis === "j" ? c : shade(c));

export function drawLady({ g, T, Rr, B, Lp, face, h, pal, who, lit, plaque = false }: LadyArgs) {
  const { body, trim, accent, roof } = pal;
  const other: Axis = face === "i" ? "j" : "i";
  const FR = { i: { o: B, sy: -1, nx: 1 }, j: { o: Lp, sy: 1, nx: -1 } };
  /** Point on wall `f` at u across, n out from the wall, z up. */
  const pt = (f: Axis, u: number, n: number, z: number): Pt =>
    [FR[f].o[0] + u + FR[f].nx * n, FR[f].o[1] + (FR[f].sy * u) / 2 + n / 2 - z];
  const quad = (f: Axis, u0: number, u1: number, z0: number, z1: number, n = 0): Pt[] =>
    [pt(f, u0, n, z0), pt(f, u1, n, z0), pt(f, u1, n, z1), pt(f, u0, n, z1)];
  const paint = (pts: Pt[], c: string) => fillPoly(g, pts, c, who);
  const up = (p: Pt, z: number): Pt => [p[0], p[1] - z];
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  /** Range of u for something laid out for a right-hand door face, mirrored on the left-hand one. */
  const ur = (a: number, b: number): [number, number] => (face === "i" ? [a, b] : [W - b, W - a]);
  const floors = (extra = 0) => { const k: number[] = []; for (let f = 0; WIN0 + FLOOR * f + 11 <= h - 3 - extra; f++) k.push(f); return k; };
  const glass = (id: number) => (lit(id) ? "#ffe9a3" : "#c8e6f2");

  const box = (f: Axis, u0: number, u1: number, n0: number, n1: number, z0: number, z1: number, base: string) => {
    const sideU = f === "i" ? u0 : u1, o: Axis = f === "i" ? "j" : "i";
    paint(quad(f, u0, u1, z0, z1, n1), sh(base, f));
    paint([pt(f, sideU, n0, z0), pt(f, sideU, n1, z0), pt(f, sideU, n1, z1), pt(f, sideU, n0, z1)], sh(base, o));
    paint([pt(f, u0, n0, z1), pt(f, u1, n0, z1), pt(f, u1, n1, z1), pt(f, u0, n1, z1)], topOf(base));
  };
  let wid = 0;
  const win = (f: Axis, u0: number, z0: number, n: number, wd: number, hg: number) => {
    paint(quad(f, u0 - 1, u0 + wd + 1, z0 - 1, z0 + hg + 1, n), sh(trim, f));
    paint(quad(f, u0, u0 + wd, z0, z0 + hg, n), glass(++wid));
    paint(quad(f, u0, u0 + wd, z0 + hg * 0.5 - 0.5, z0 + hg * 0.5 + 0.5, n), sh(trim, f));
    paint(quad(f, u0 - 1, u0 + wd + 1, z0 + hg + 1, z0 + hg + 2, n), sh(accent, f));
  };

  // walls, skirt, belt courses, cornice with dentils, corner board
  for (const f of ["j", "i"] as const) {
    paint(quad(f, 0, W, 0, h), sh(body, f));
    paint(quad(f, 0, W, 0, 5), sh(mul(body, 0.86), f));
    for (const k of floors().slice(1)) paint(quad(f, 0, W, WIN0 + FLOOR * k - 3, WIN0 + FLOOR * k - 1), sh(trim, f));
    paint(quad(f, 0, W, h - 3, h), sh(trim, f));
    for (let u = 1; u < W; u += 2) paint(quad(f, u, u + 1, h - 5, h - 3), sh(mul(trim, 0.8), f));
  }
  paint(quad("i", 0, 1, 0, h - 3), shade(trim));
  paint(quad("j", W - 1, W, 0, h - 3), trim);

  // windows on the side wall (the one without the door)
  for (const k of floors()) for (const u of [3, 12]) win(other, u, WIN0 + FLOOR * k, 0, 5, 11);

  // door face: stoop, door, bay window, windows above the door
  const [d0, d1] = ur(2, 9);
  const [s0, s1] = ur(1, 10);
  box(face, s0, s1, 0, 7, 0, 2, mix(trim, "#c9bfae", 0.3));
  box(face, s0 + 0.5, s1 - 0.5, 0, 4, 2, 4, mix(trim, "#c9bfae", 0.2));
  box(face, s0 + 1, s1 - 1, 0, 2, 4, 5, mix(trim, "#c9bfae", 0.1));
  paint(quad(face, d0, d1, 5, 22), sh(trim, face));
  const doorPts: Pt[] = [
    pt(face, d0 + 1, 0, 5), pt(face, d1 - 1, 0, 5), pt(face, d1 - 1, 0, 19.5), pt(face, d1 - 2, 0, 20.5),
    pt(face, d0 + 2, 0, 20.5), pt(face, d0 + 1, 0, 19.5),
  ];
  paint(doorPts, sh(accent, face));
  paint(quad(face, d0 + 2, d1 - 2, 15, 19, 0), glass(++wid));
  const knob = face === "i" ? d1 - 2.5 : d0 + 1.5;
  paint(quad(face, knob, knob + 1, 11, 12), sh(trim, face));
  for (const k of floors().slice(1).filter(k => !plaque || WIN0 + FLOOR * k + 11 < h - 12)) win(face, d0 + 1, WIN0 + FLOOR * k, 0, 5, 11);

  // bay window: two floors tall, with a little cap
  const [b0, b1] = ur(11, 19);
  const bayTop = WIN0 + FLOOR + 11 + 2;
  box(face, b0, b1, 0, 4, 5, bayTop, body);
  const sideU = face === "i" ? b0 : b1;
  for (const k of [0, 1]) {
    const z0 = WIN0 + FLOOR * k;
    paint(quad(face, b0 + 1, b1 - 1, z0 - 1, z0 + 12, 4), sh(trim, face));
    paint(quad(face, b0 + 1.5, b1 - 1.5, z0, z0 + 11, 4), glass(++wid));
    const m = (b0 + b1) / 2;
    paint(quad(face, m - 0.5, m + 0.5, z0, z0 + 11, 4), sh(trim, face));
    paint([pt(face, sideU, 1, z0), pt(face, sideU, 3, z0), pt(face, sideU, 3, z0 + 11), pt(face, sideU, 1, z0 + 11)], glass(++wid));
  }
  paint(quad(face, b0, b1, WIN0 + 12, WIN0 + FLOOR - 1, 4), sh(trim, face));
  box(face, b0 - 0.5, b1 + 0.5, 0, 4.8, bayTop, bayTop + 2.5, accent);
  for (const k of floors().filter(k => k >= 2 && (!plaque || WIN0 + FLOOR * k + 11 < h - 12))) win(face, b0 + 1, WIN0 + FLOOR * k, 0, 6, 11);

  // roof slope above the side wall, with shingle bands and a ridge cap
  const [EA, EB, RA, RB] = face === "i"
    ? [up(Lp, h), up(B, h), up(mid(Lp, T), h + RH), up(mid(B, Rr), h + RH)]
    : [up(B, h), up(Rr, h), up(mid(Lp, B), h + RH), up(mid(T, Rr), h + RH)];
  const rt = sh(roof, other), BANDS = 7;
  for (let k = 0; k < BANDS; k++) {
    const t0 = k / BANDS, t1 = (k + 1) / BANDS;
    paint([lerp(EA, RA, t0), lerp(EB, RB, t0), lerp(EB, RB, t1), lerp(EA, RA, t1)], k % 2 ? mul(rt, 0.93) : rt);
  }
  paint([lerp(EA, RA, 0.93), lerp(EB, RB, 0.93), RB, RA], mix(rt, "#ffffff", 0.35));

  // front gable: painted rake boards, banded shingles, a round attic window
  const m = RH / (W / 2), t = 1.8;
  const gz = (z: number) => (z + t) / m;          // inner half-width offset at height z above the eave
  paint([pt(face, 0, 0, h), pt(face, W, 0, h), pt(face, W / 2, 0, h + RH)], sh(trim, face));
  const innerTop = RH - t;
  const tri = (z0: number, z1: number): Pt[] => {
    const a = Math.min(z1, innerTop);
    return [pt(face, gz(z0), 0, h + z0), pt(face, W - gz(z0), 0, h + z0), pt(face, W - gz(a), 0, h + a), pt(face, gz(a), 0, h + a)];
  };
  const shingleA = mix(accent, "#ffffff", 0.3), shingleB = mix(accent, "#ffffff", 0.12);
  paint(tri(1, innerTop), shingleA);
  for (let z = 2; z < innerTop; z += 2) paint(tri(z, z + 1), shingleB);
  const cx = W / 2;
  paint([pt(face, cx - 2.5, 0, h + 2.5), pt(face, cx + 2.5, 0, h + 2.5), pt(face, cx + 2.5, 0, h + 7), pt(face, cx + 1.5, 0, h + 8.5), pt(face, cx - 1.5, 0, h + 8.5), pt(face, cx - 2.5, 0, h + 7)], sh(trim, face));
  paint(quad(face, cx - 1.5, cx + 1.5, h + 3.5, h + 7.5), glass(++wid));

  // chimney on the ridge
  const C = face === "i" ? lerp(RA, RB, 0.3) : lerp(RA, RB, 0.7);
  const t0: Pt = [C[0], C[1] - 2], brick = mix(accent, "#c9806d", 0.6);
  const ch = (p: Pt, z: number): Pt => [p[0], p[1] - z];
  const cR: Pt = [t0[0] + 4, t0[1] + 2], cB: Pt = [t0[0], t0[1] + 4], cL: Pt = [t0[0] - 4, t0[1] + 2];
  paint([ch(cL, -4), ch(cB, -4), ch(cB, 9), ch(cL, 9)], brick);
  paint([ch(cB, -4), ch(cR, -4), ch(cR, 9), ch(cB, 9)], shade(brick));
  paint([ch(t0, 9), ch(cR, 9), ch(cB, 9), ch(cL, 9)], topOf(brick));
  paint([ch(t0, 11), ch(cR, 11), ch(cB, 11), ch(cL, 11)], mix(trim, "#ffffff", 0));
  paint([ch(cL, 9), ch(cB, 9), ch(cB, 11), ch(cL, 11)], sh(trim, "j"));
  paint([ch(cB, 9), ch(cR, 9), ch(cR, 11), ch(cB, 11)], sh(trim, "i"));
}
