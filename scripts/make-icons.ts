/* Writes the PWA icons as true pixel art: the 16 x 16 app icon grid scaled by
   whole numbers, padded with the same background color where needed. */
import { png } from "../shared/png";
import { writeFileSync, mkdirSync } from "node:fs";
import { appIcon } from "../src/pixel/icons";
import { blank, stamp, fromRows } from "../src/pixel/grid";

const out = "public/icons";
mkdirSync(out, { recursive: true });
const icon = appIcon(), BG = "#f6c25b";
writeFileSync(`${out}/icon-192.png`, png(icon, 12));            // 16 x 12 = 192
writeFileSync(`${out}/icon-512.png`, png(icon, 32));            // 16 x 32 = 512
writeFileSync(`${out}/maskable-512.png`, png(icon, 24, 64, BG)); // safe zone padding
writeFileSync(`${out}/apple-touch-icon.png`, png(icon, 11, 2, BG)); // 176 + 4 = 180
writeFileSync(`${out}/favicon-32.png`, png(icon, 2));
// monochrome badge (Android status bar): white house on transparent
const badge = fromRows([
  ".......##.......", "......####......", ".....######.....", "....########....", "...##########...", "..############..",
  ".##############.", "..############..", "..############..", "..#####..#####..", "..#####..#####..", "..#####..#####..",
  "..#####..#####..", "..############..", "................", "................",
], { "#": "#ffffff" }, "badge");
const b = blank(16, 16); stamp(b, badge, 0, 0);
writeFileSync(`${out}/badge-96.png`, png(b, 6));
console.log("icons written");
