import { paint, pixelCheck } from "../pixel/canvas";
import { character, HAIRSTYLES, HATS, OUTFITS, SKINS, HAIR_COLORS, TOP_COLORS, type Look, type CharMood } from "../pixel/character";
import { drawTown, type TownMember } from "../pixel/town";
import { blank, stamp, type Grid } from "../pixel/grid";
import { appIcon, icon, ICON_NAMES } from "../pixel/icons";
import type { Phase } from "../../shared/time";

const root = document.getElementById("root")!;
const params = new URLSearchParams(location.search);
function show(g: Grid, scale: number, cap: string, parent: HTMLElement) {
  const f = document.createElement("figure");
  const cv = document.createElement("canvas"); cv.dataset.px = cap;
  f.appendChild(cv); paint(cv, g, scale);
  const c = document.createElement("div"); c.textContent = cap; f.appendChild(c);
  parent.appendChild(f);
}
function row(title: string) { const h = document.createElement("h3"); h.textContent = title; root.appendChild(h); const r = document.createElement("div"); r.className = "row"; root.appendChild(r); return r; }
const pad = (g: Grid, bg = "#dff0ea") => { const o = blank(g.w + 4, g.h + 4, bg); stamp(o, g, 2, 2); return o; };
const base: Look = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: true };
const S = Number(params.get("s") || 5);

if (!params.has("town")) {
  let r = row("Hair");
  HAIRSTYLES.forEach((h, k) => show(pad(character({ ...base, hair: h, hairColor: HAIR_COLORS[k % 8] })), S, h, r));
  r = row("Hats");
  for (const hat of HATS) for (const h of ["Short", "Long", "Curly"] as const) show(pad(character({ ...base, hat, hair: h })), S, `${hat} ${h}`, r);
  r = row("Outfits");
  OUTFITS.forEach((o, k) => show(pad(character({ ...base, outfit: o, top: TOP_COLORS[k], bag: k % 2 === 0, hair: "Short", skin: SKINS[k] })), S, o, r));
  r = row("Moods");
  for (const m of ["fresh", "stinky", "hungry", "pooped"] as CharMood[]) for (const f of [0, 1]) show(pad(character(base, { mood: m, frame: f })), S, `${m} f${f}`, r);
  r = row("Skins");
  SKINS.forEach((s, k) => show(pad(character({ ...base, skin: s, hair: HAIRSTYLES[k], hairColor: HAIR_COLORS[(k + 3) % 8], top: TOP_COLORS[(k + 2) % 8] })), S, s, r));
  r = row("Icons");
  show(appIcon(), 6, "app", r);
  for (const n of ICON_NAMES) show(icon(n), 4, n, r);
}
if (params.has("town") || params.has("all")) {
  const n = Number(params.get("n") || 5);
  const members: TownMember[] = Array.from({ length: n }, (_, k) => ({
    id: `m${k}`, slot: k, status: k === n - 1 && n > 2 ? "bus" : "in", bars: [0, 1, 2, 3][k % 4], highlight: k === 1,
    look: { ...base, hair: HAIRSTYLES[k % 6], hairColor: HAIR_COLORS[k % 8], skin: SKINS[k % 6], outfit: OUTFITS[k % 5], top: TOP_COLORS[(k + 1) % 8], hat: HATS[k % 3], bag: k % 2 === 0 },
  }));
  const phases = (params.get("phase") ? [params.get("phase")] : ["day", "night"]) as Phase[];
  for (const p of phases) { const r = row(`Town ${n} ${p}`); const t = drawTown(members, Number(params.get("f") || 2), p); show(t.grid, Number(params.get("ts") || 2), `${t.L.N}x${t.L.N}`, r); r.style.background = p === "night" ? "#22284d" : "#cfe8f4"; }
}
const res = pixelCheck();
const out = document.createElement("pre"); out.id = "check"; out.textContent = `pixel check ${res.ok ? "PASSED" : "FAILED"}: ${res.count} canvases ${res.problems.join("; ")}`; root.prepend(out);
