/* Color math used only to pick whole-cell palette colors. */
export const hexRGB = (h: string): [number, number, number] =>
  [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const toHex = ([r, g, b]: number[]) =>
  "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number) => {
  const A = hexRGB(a), B = hexRGB(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};
export const mul = (a: string, k: number) => toHex(hexRGB(a).map(v => v * k));
