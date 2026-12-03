import { blank, rect, stamp, put } from "./grid";
import { textGrid, textWidth } from "./font";

/** Word wrap, splitting a word only when it cannot fit on its own. */
export function billboardLines(message: string): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of message.trim().split(/\s+/)) {
    if (line && textWidth(`${line} ${word}`) <= 72) { line += ` ${word}`; continue; }
    if (line) { lines.push(line); line = ""; }
    for (const ch of word) {
      if (line && textWidth(line + ch) > 72) { lines.push(line); line = ""; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["YOUR WORDS HERE"];
}

/** The approved teal park sign. Text and wood share the same 2:1 plane.
    "i" runs down to the right; "j" runs down to the left, along the other road. */
export function billboardGrid(message: string, dir: "i" | "j" = "i") {
  const lines = billboardLines(message);
  const w = Math.max(58, ...lines.map(textWidth)) + 8;
  const h = lines.length * 9 + 8;
  const face = blank(w, h);
  rect(face, 0, 0, w, h, "#a0ccd0");
  rect(face, 2, 2, w - 4, h - 5, "#fbf3e6");
  rect(face, 3, h - 3, w - 6, 2, "#e29bb6");
  lines.forEach((line, i) => {
    const t = textGrid(line, "#6c6690");
    stamp(face, t, Math.floor((w - t.w) / 2), 4 + i * 9);
  });
  const fl = dir === "i" ? (x: number) => x : (x: number) => w - 1 - x;
  const off = dir === "i" ? 0 : 1;   // leave room for the back edge on the left
  // One cell of thickness: the board's back edge peeks out above and behind the face.
  const g = blank(w + 1, h + Math.ceil(w / 2) + 11);
  for (const x of [7, w - 10]) {
    const y = h + 1 + Math.floor(fl(x) / 2) - 1;
    rect(g, x + off, y, 3, 10, "#a87650");
    rect(g, x + off, y, 1, 10, "#e0b483");
  }
  const back = dir === "i" ? 1 : -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (face.cells[y][x]) put(g, x + off + back, y + Math.floor(fl(x) / 2), "#7fa9ad");
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (face.cells[y][x]) put(g, x + off, y + 1 + Math.floor(fl(x) / 2), face.cells[y][x]!);
  }
  for (let x = 0; x < w; x++) put(g, x + off, h + 1 + Math.floor(fl(x) / 2), "#85b4b8");
  return g;
}

/** Two feet on the central green, in front of the road and behind the plaza. */
export function billboardPlacement(OX: number, OY: number, message: string, bottom = 152, minTop?: number) {
  const board = billboardGrid(message);
  if (minTop !== undefined) bottom = Math.max(bottom, minTop + board.h);
  return { x: OX - 29, y: OY + bottom - board.h, depth: bottom / 12, board };
}

/** The wall plaque seen straight on, with its complete readable message. */
export function billboardFlatGrid(message: string) {
  const lines = billboardLines(message);
  const w = Math.max(58, ...lines.map(textWidth)) + 8;
  const h = lines.length * 9 + 8;
  const g = blank(w, h + 1);
  rect(g, 0, 0, w, h, "#a0ccd0");
  rect(g, 2, 2, w - 4, h - 5, "#fbf3e6");
  rect(g, 3, h - 3, w - 6, 2, "#e29bb6");
  rect(g, 0, h, w, 1, "#85b4b8");
  lines.forEach((line, i) => {
    const t = textGrid(line, "#6c6690");
    stamp(g, t, Math.floor((w - t.w) / 2), 4 + i * 9);
  });
  return g;
}

/** Ownership is separate from the house so tapping the plaque opens its close-up. */
export const WALL_SIGN_OWNER = "__sign";

/** Miniature on the native town grid. The close-up retains every message character. */
export function wallPlaqueGrid(message: string, face: "i" | "j" = "j") {
  const w = 18, h = 9;
  const flat = blank(w, h, "#7fa9ad");
  rect(flat, 1, 1, w - 2, h - 2, "#fbf3e6");
  const lines = billboardLines(message);
  const text = blank(Math.max(...lines.map(textWidth)), lines.length * 9 - 2);
  lines.forEach((line, n) => stamp(text, textGrid(line, "#6c6690"), 0, n * 9));
  // Sample the actual lettering into the tiny plaque, rather than widening the
  // house or covering neighbours. Tapping it reveals the full-size pixel text.
  for (let y = 0; y < 5; y++) for (let x = 0; x < 14; x++) {
    const color = text.cells[Math.min(text.h - 1, Math.floor(y * text.h / 5))][Math.min(text.w - 1, Math.floor(x * text.w / 14))];
    if (color) put(flat, x + 2, y + 2, color);
  }
  const grid = blank(w, h + Math.floor((w - 1) / 2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    put(grid, x, y + Math.floor((face === "j" ? x : w - 1 - x) / 2), flat.cells[y][x]!);
  return grid;
}
