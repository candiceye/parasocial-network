/* PIXEL RULE: every piece of art is a grid of cells; each cell is one solid
   palette color (#rrggbb) or empty (null). Polygons rasterize by testing each
   cell's center, so no cell is ever split. Scenes are composed by stamping
   grids into one grid, never by positioning pieces with CSS. */
export type Cell = string | null;
export type Layer = "c" | null; // "c" marks character cells (tinted more gently)
export interface Grid {
  w: number; h: number;
  cells: Cell[][];
  own?: (string | null)[][];   // who owns each cell (tap targets in the town)
  lay?: Layer[][];
}
export type Pt = [number, number];

const HEX = /^#[0-9a-f]{6}$/;

export function blank(w: number, h: number, fill: Cell = null, meta = false): Grid {
  const mk = <T,>(v: T) => Array.from({ length: h }, () => Array<T>(w).fill(v));
  const g: Grid = { w, h, cells: mk<Cell>(fill) };
  if (meta) { g.own = mk<string | null>(null); g.lay = mk<Layer>(null); }
  return g;
}

/** Build a grid from a character map and a palette. Throws on bad rows or keys. */
export function fromRows(rows: string[], pal: Record<string, string>, name = "sprite"): Grid {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name}: row ${i} is ${r.length} wide, expected ${w}: "${r}"`);
    for (const ch of r) if (ch !== "." && !(ch in pal)) throw new Error(`${name}: unknown color key "${ch}"`);
  });
  for (const [k, c] of Object.entries(pal)) if (!HEX.test(c)) throw new Error(`${name}: key ${k} has bad color ${c}`);
  return { w, h: rows.length, cells: rows.map(r => [...r].map(ch => (ch === "." ? null : pal[ch]))) };
}

/** Mirror half rows into symmetric full rows. */
export function sym(half: string[], name = "sym"): string[] {
  const hw = half[0].length;
  return half.map((r, i) => {
    if (r.length !== hw) throw new Error(`${name}: half row ${i} is ${r.length}, expected ${hw}`);
    return r + [...r].reverse().join("");
  });
}

export function stamp(dst: Grid, src: Grid, x0: number, y0: number, owner?: string | null, layer: Layer = null) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.cells[y][x];
    const X = x0 + x, Y = y0 + y;
    if (c && X >= 0 && Y >= 0 && X < dst.w && Y < dst.h) {
      dst.cells[Y][X] = c;
      if (dst.own && owner !== undefined) dst.own[Y][X] = owner;
      if (dst.lay) dst.lay[Y][X] = layer;
    }
  }
}

export function put(g: Grid, x: number, y: number, c: string, owner?: string | null, layer: Layer = null) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && y >= 0 && x < g.w && y < g.h) {
    g.cells[y][x] = c;
    if (g.own && owner !== undefined) g.own[y][x] = owner;
    if (g.lay) g.lay[y][x] = layer;
  }
}

/** Fill a convex polygon: a cell is filled when its center is inside. */
export function fillPoly(g: Grid, pts: Pt[], c: string, owner?: string | null) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(g.w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(g.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    let pos = false, neg = false;
    for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
      const cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (cr > 0) pos = true; else if (cr < 0) neg = true;
    }
    if (!(pos && neg)) {
      g.cells[y][x] = c;
      if (g.own && owner !== undefined) g.own[y][x] = owner;
      if (g.lay) g.lay[y][x] = null;
    }
  }
}

/** Fill a rectangle of cells. */
export function rect(g: Grid, x: number, y: number, w: number, h: number, c: string) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(g, xx, yy, c);
}

/** Every color used in a grid (lowercase). */
export function palette(g: Grid): Set<string> {
  const s = new Set<string>();
  for (const row of g.cells) for (const c of row) if (c) s.add(c.toLowerCase());
  return s;
}
