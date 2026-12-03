/* Writes the PWA icons as true pixel art: the 20 x 20 app icon grid scaled by
   whole numbers, padded with the same background color where needed. */
import { png } from "../shared/png";
import { writeFileSync, mkdirSync } from "node:fs";
import { appIcon } from "../src/pixel/icons";
import { blank, stamp } from "../src/pixel/grid";

import { ICON_TOMATO } from "../src/pixel/props";

const out = "public/icons";
mkdirSync(out, { recursive: true });
const icon = appIcon(), BG = "#f6c25b";
writeFileSync(`${out}/icon-192.png`, png(icon, 9, 6, BG));
writeFileSync(`${out}/icon-512.png`, png(icon, 25, 6, BG));
writeFileSync(`${out}/maskable-512.png`, png(icon, 20, 56, BG));
writeFileSync(`${out}/apple-touch-icon.png`, png(icon, 9));
writeFileSync(`${out}/favicon-32.png`, png(icon, 1, 6, BG));
// Monochrome tomato silhouette for the Android status bar.
const b = blank(16, 16); stamp(b, ICON_TOMATO, 3, 4);
b.cells = b.cells.map(row => row.map(cell => cell ? "#ffffff" : null));
writeFileSync(`${out}/badge-96.png`, png(b, 6));
console.log("icons written");
