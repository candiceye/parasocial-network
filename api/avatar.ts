import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { avatarAsset, lookFromKey } from "../shared/avatar-icon.js";
import { png } from "../shared/png.js";
import { headGrid } from "../src/pixel/portrait.js";
import { blank, stamp } from "../src/pixel/grid.js";

const yellow = "#ffcf5a";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const params = new URL(req.url || "/", "http://localhost").searchParams;
  const key = params.get("look") || "";
  const asset = params.get("asset");
  const look = lookFromKey(key);
  if (!look || !asset) { res.status(400).end(); return; }
  if (asset === "install") {
    // A new document gives Safari and Chrome the saved face before either offers installation.
    const template = await readFile(join(process.cwd(), process.env.VERCEL ? "dist/index.html" : "index.html"), "utf8");
    const html = template.replace('href="/manifest.webmanifest"', 'href="' + avatarAsset(key, "manifest").replace("&", "&amp;") + '"')
      .replace('href="/icons/apple-touch-icon.png"', 'href="' + avatarAsset(key, "180").replace("&", "&amp;") + '"');
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.end(html);
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=86400");
  if (asset === "manifest") {
    const template = await readFile(join(process.cwd(), "public/manifest.webmanifest"), "utf8");
    const manifest = JSON.parse(template);
    manifest.id = "/";
    for (const entry of manifest.icons) {
      entry.src = avatarAsset(key, entry.purpose === "maskable" ? "maskable" : entry.sizes.split("x")[0]);
    }
    res.setHeader("Content-Type", "application/manifest+json");
    res.end(JSON.stringify(manifest));
    return;
  }
  if (!["180", "192", "512", "maskable"].includes(asset)) { res.status(404).end(); return; }
  const size = asset === "maskable" ? 512 : Number(asset);
  const flags = key.split("~")[1] || "00";
  const face = headGrid(look, { bars: Number(flags[0]), tomatoed: flags[1] === "1" }, yellow);
  const side = asset === "maskable" ? 36 : 26;
  const grid = blank(side, side, yellow);
  stamp(grid, face, Math.floor((side-face.w)/2), Math.floor((side-face.h)/2));
  const scale = Math.floor(size / side);
  res.setHeader("Content-Type", "image/png");
  res.end(png(grid, scale, (size - scale * side) / 2, yellow));
}
