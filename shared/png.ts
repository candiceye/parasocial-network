import { deflateSync } from "node:zlib";
import { hexRGB } from "../src/pixel/color.js";
import type { Grid } from "../src/pixel/grid.js";

function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function png(g: Grid, scale: number, pad = 0, padColor?: string): Buffer {
  const W = g.w * scale + pad * 2, H = g.h * scale + pad * 2;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  const bg = padColor ? hexRGB(padColor) : null;
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const gx = Math.floor((x - pad) / scale), gy = Math.floor((y - pad) / scale);
      const inside = x >= pad && y >= pad && gx < g.w && gy < g.h;
      const c = inside ? g.cells[gy][gx] : null;
      const rgb = c ? hexRGB(c) : bg;
      const i = y * (W * 4 + 1) + 1 + x * 4;
      if (rgb) { raw[i] = rgb[0]; raw[i + 1] = rgb[1]; raw[i + 2] = rgb[2]; raw[i + 3] = 255; }
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
