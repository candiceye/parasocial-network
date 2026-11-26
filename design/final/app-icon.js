/* Parasocial Network app icon. Source of truth.
   30 x 30 cells, Softserve style (no outline, color-separated shapes).
   One character = one cell. Every cell is filled (iOS and Android mask the
   corners themselves, so the art is a full square).

   Rebuilt from the placeholder appIcon() in design/screens-v11.html
   (18 x 18) at 30 x 30 so it exports to 180, 192 and 512 px by whole-number
   scaling. */

export const APP_ICON_PALETTE = {
  B: "#ffcf5a", // background yellow
  h: "#4d4066", // hair
  a: "#46395d", // hair shadow (right edges, under bangs)
  c: "#9189a0", // hair shine band
  s: "#fde7d6", // skin
  d: "#cfbbb3", // skin shadow (under hair, right edge, chin crop)
  e: "#4d4066", // eyes
  f: "#f8b5ad", // blush
  m: "#e07d86", // mouth
};

export const APP_ICON_MAP = [
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  "BBBBBBBBBBhhhhhhhhhaBBBBBBBBBB",
  "BBBBBBBBhhhhhhhhhhhhhaBBBBBBBB",
  "BBBBBBBhhcccchhhhcccchaBBBBBBB",
  "BBBBBBhccchhhhhhhhhhcccaBBBBBB",
  "BBBBBhcchhhhhhhhhhhhhhccaBBBBB",
  "BBBBhhhhhhhhhhhhhhhhhhhhhaBBBB",
  "BBBhhhhhhhhhhhhhhhhhhhhhhhhBBB",
  "BBBhhhhhhhhhhhhhhhhhhhhhhhhBBB",
  "BBBhhhhhhhhhaaaaaahhhhhhhhhBBB",
  "BBBhhhhhhhhaddddddahhhhhhhhBBB",
  "BBBhhhhhaaadssssssdaaahhhhhBBB",
  "BBBhhhhadddssssssssdddahhhhBBB",
  "BBBhhhadssssssssssssssdhhhhBBB",
  "BBBhhhasssssssssssssssdhhhhBBB",
  "BBBhhhassseesssssseessdhhhhBBB",
  "BBBhhhassseesssssseessdhhhhBBB",
  "BBBhhhasffssssssssssffdhhhhBBB",
  "BBBhhhassssssmmmmsssssdhhhhBBB",
  "BBBhhhasssssssmmssssssdhhhhBBB",
  "BBBhhhasssssssssssssssdhhhhBBB",
  "BBBhhhasssssssssssssssdhhhhBBB",
  "BBBhhhaddddddddddddddddhhhhBBB",
];

/* Returns a square grid of hex colors, (30 + 2 * pad) cells per side.
   Padding adds background cells on the top, left and right, and continues
   the face/hair downward at the bottom (so the chin crop stays at the edge
   instead of showing a yellow strip). pad = 1 gives the 32 x 32 grid used
   for 192 px (6x) and 512 px (16x). */
export function appIconGrid(pad = 0) {
  const n = APP_ICON_MAP.length;
  APP_ICON_MAP.forEach((r, i) => {
    if (r.length !== n) throw new Error(`app icon: row ${i} is ${r.length}, expected ${n}`);
    for (const k of r) if (!(k in APP_ICON_PALETTE)) throw new Error(`app icon: key "${k}" not in palette`);
  });
  const rows = APP_ICON_MAP.slice();
  for (let i = 0; i < pad; i++) rows.splice(rows.length - 1, 0, APP_ICON_MAP[n - 2]);
  const bgRow = "B".repeat(n);
  for (let i = 0; i < pad; i++) rows.unshift(bgRow);
  const side = "B".repeat(pad);
  return rows.map(r => [...(side + r + side)].map(k => APP_ICON_PALETTE[k]));
}
