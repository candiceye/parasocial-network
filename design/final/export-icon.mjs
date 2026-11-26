/* Writes app-icon-180.png, app-icon-192.png, app-icon-512.png next to this file.
   Run: node design/final/export-icon.mjs
   Each PNG is the cell grid scaled by a whole number (nearest neighbor),
   fully opaque, palette colors only. */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appIconGrid, APP_ICON_PALETTE } from "./app-icon.js";

const here = dirname(fileURLToPath(import.meta.url));
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(grid, scale) {
  const n = grid.length, size = n * scale;
  if (!Number.isInteger(scale) || scale < 1) throw new Error("scale must be a whole number");
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const hex = grid[Math.floor(y / scale)][Math.floor(x / scale)];
      const v = parseInt(hex.slice(1), 16), i = row + 1 + x * 3;
      raw[i] = v >> 16; raw[i + 1] = (v >> 8) & 255; raw[i + 2] = v & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const palette = new Set(Object.values(APP_ICON_PALETTE));
for (const [px, pad, scale] of [[180, 0, 6], [192, 1, 6], [512, 1, 16]]) {
  const g = appIconGrid(pad);
  if (g.length * scale !== px) throw new Error(`${px}: ${g.length} x ${scale} != ${px}`);
  if (g.some(r => r.some(c => !palette.has(c)))) throw new Error(`${px}: off-palette cell`);
  writeFileSync(join(here, `app-icon-${px}.png`), png(g, scale));
  console.log(`app-icon-${px}.png: ${g.length} x ${g.length} cells at ${scale}x`);
}
