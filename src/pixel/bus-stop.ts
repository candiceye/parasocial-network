/* Bus stop v2 (mockup): a shelter built on the town's iso axes, a parked bus, and a "MOVE IN"
   sign on each future lot. Coordinates follow drawCar: a = 12 * i, b = 12 * j, z up;
   screen = (ox + 2 * (a - b), oy + a + b - z). Solid cells only. */
import { blank, fillPoly, fromRows, put, rect, stamp, type Grid, type Pt } from "./grid";

type Cols = [string, string, string];   // +j face (left on screen), +i face (right on screen), top

export function isoTools(g: Grid, ox: number, oy: number) {
  const scr = (a: number, b: number, z: number): Pt => [ox + 2 * (a - b), oy + a + b - z];
  const quad = (c: string, ...v: [number, number, number][]) => fillPoly(g, v.map(p => scr(...p)), c, null);
  const box = (a0: number, a1: number, b0: number, b1: number, z0: number, z1: number, cols: Cols) => {
    quad(cols[0], [a0, b1, z0], [a1, b1, z0], [a1, b1, z1], [a0, b1, z1]);
    quad(cols[1], [a1, b0, z0], [a1, b1, z0], [a1, b1, z1], [a1, b0, z1]);
    quad(cols[2], [a0, b0, z1], [a1, b0, z1], [a1, b1, z1], [a0, b1, z1]);
  };
  return { scr, quad, box };
}

/** Shelter along the road: glass back toward the road, open toward the park, bench, roof. */
export function drawShelter(g: Grid, ox: number, oy: number, a0: number, b0: number) {
  const { box, quad } = isoTools(g, ox, oy);
  const a1 = a0 + 14, b1 = b0 + 5;
  const post: Cols = ["#7d76a3", "#6c6690", "#8f88b5"];
  box(a0, a1, b0, b0 + 0.7, 1, 15, ["#d6ebf5", "#bcdbe9", "#eef7fb"]);           // glass back
  quad("#eef7fb", [a0 + 2, b0 + 0.7, 13], [a0 + 5, b0 + 0.7, 13], [a0 + 3, b0 + 0.7, 9], [a0 + 2, b0 + 0.7, 9]);   // glint
  box(a0 + 2, a1 - 2, b0 + 0.7, b0 + 2.6, 4, 5.4, ["#c99a6e", "#b08a66", "#e0b483"]);   // bench seat
  for (const a of [a0 + 3, a1 - 4]) box(a, a + 1, b0 + 1.2, b0 + 2.2, 1, 4, post);
  for (const a of [a0, a1 - 1]) for (const b of [b0, b1 - 1]) box(a, a + 1, b, b + 1, 0, 16, post);
  box(a0 - 1, a1 + 1, b0 - 1, b1 + 0.5, 16, 17.6, ["#f3a08f", "#e3897a", "#ffc2b3"]);   // roof
}

const WHEEL = fromRows([".tt.", "tttt", "tttt", ".tt."], { t: "#4d4066" }, "bus wheel");
const BUS = { side: "#f6cf6a", end: "#e5b552", top: "#fbe3a0", stripe: "#5fa8a4", glass: "#c8e6f2", glassEnd: "#b5d9ea", door: "#6c6690", light: "#fff3c4", tail: "#e8806f" };

/** A little town bus heading -i, parked with its doors (on the +j side) facing the stop. */
export function drawBus(g: Grid, ox: number, oy: number, a0: number, b0: number, night: boolean) {
  const { box, quad, scr } = isoTools(g, ox, oy);
  const L = 30, W = 8, a1 = a0 + L, b1 = b0 + W;
  box(a0, a1, b0, b1, 2, 17, [BUS.side, BUS.end, BUS.top]);
  quad(BUS.stripe, [a0, b1, 4], [a1, b1, 4], [a1, b1, 6], [a0, b1, 6]);
  quad(BUS.stripe, [a1, b0, 4], [a1, b1, 4], [a1, b1, 6], [a1, b0, 6]);
  // windows down the side, with the doors near the front
  for (let a = a0 + 9; a + 4 <= a1 - 1; a += 5) quad(BUS.glass, [a, b1, 9], [a + 4, b1, 9], [a + 4, b1, 14], [a, b1, 14]);
  quad(BUS.door, [a0 + 2, b1, 3], [a0 + 7, b1, 3], [a0 + 7, b1, 15], [a0 + 2, b1, 15]);
  quad(BUS.glass, [a0 + 2.8, b1, 7], [a0 + 4.2, b1, 7], [a0 + 4.2, b1, 14], [a0 + 2.8, b1, 14]);
  quad(BUS.glass, [a0 + 4.8, b1, 7], [a0 + 6.2, b1, 7], [a0 + 6.2, b1, 14], [a0 + 4.8, b1, 14]);
  // back window and tail lights on the end the camera sees
  quad(BUS.glassEnd, [a1, b0 + 1, 10], [a1, b1 - 1, 10], [a1, b1 - 1, 14], [a1, b0 + 1, 14]);
  for (const [w0, w1] of [[b0 + 0.6, b0 + 2], [b1 - 2, b1 - 0.6]]) quad(night ? "#ff8f7a" : BUS.tail, [a1, w0, 6.6], [a1, w1, 6.6], [a1, w1, 8.4], [a1, w0, 8.4]);
  // destination sign on the roof edge
  quad("#6c6690", [a0 + 1, b1, 15.4], [a0 + 8, b1, 15.4], [a0 + 8, b1, 16.6], [a0 + 1, b1, 16.6]);
  for (const a of [a0 + 6, a1 - 6]) { const [x, y] = scr(a, b1, 2); stamp(g, WHEEL, Math.round(x) - 2, Math.round(y) - 2, null); }
}

/** A little yard sign on a future lot: a small plain board on one middle post.
    The board sits on the lot's front plane: facing +j (top row) or, mirrored, facing +i (left column). */
export function moveInSign(face: "i" | "j" = "j"): Grid {
  const w = 9, h = 8;
  const board = blank(w, h);
  rect(board, 0, 0, w, h, "#f3a08f");
  rect(board, 1, 1, w - 2, h - 2, "#fffaf0");
  const g = blank(w, h + Math.ceil(w / 2) + 6);
  const drop = (x: number) => Math.floor((face === "j" ? x : w - 1 - x) / 2);
  const mid = Math.floor(w / 2), postTop = h + drop(mid) - 1;
  rect(g, mid, postTop, 1, 6, "#a87650");
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (board.cells[y][x]) put(g, x, y + drop(x), board.cells[y][x]!);
  return g;
}
