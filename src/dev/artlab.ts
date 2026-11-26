import { paint, pixelCheck } from "../pixel/canvas";
import { character, HAIRSTYLES, HAIR_MENU, FACIAL_HAIRS, OUTFIT_MENU, HATS, OUTFITS, SKINS, HAIR_COLORS, TOP_COLORS, type Look, type CharMood } from "../pixel/character";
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
  const only = params.get("only");           // ?only=hair,hats,... to focus the lab
  const on = (k: string) => !only || only.split(",").includes(k);
  // ?hairs=Afro,Locs and ?hatlist=Santa,Cowboy narrow the hat and hair rows (names as shown)
  const pickList = <T extends string>(key: string, all: readonly T[]) => { const v = params.get(key); return v ? all.filter(a => v.split(",").includes(a)) : all; };
  const hairList = pickList("hairs", HAIR_MENU), hatList = pickList("hatlist", HATS);
  let r: HTMLElement;
  if (on("hair")) {
    r = row("Hair (every style)");
    hairList.forEach((h, k) => show(pad(character({ ...base, hair: h, hairColor: HAIR_COLORS[k % 8] })), S, h, r));
    r = row("Hair on a dark color, to read the shine band");
    hairList.forEach(h => show(pad(character({ ...base, hair: h, hairColor: HAIR_COLORS[0], skin: SKINS[4] })), S, h, r));
  }
  if (on("facial")) {
    r = row("Facial hair, over several hairstyles and skin tones");
    for (const f of FACIAL_HAIRS) HAIR_MENU.filter((_, k) => k % 3 === 0).forEach((h, k) => show(pad(character({ ...base, facialHair: f, hair: h, hairColor: HAIR_COLORS[(k + 1) % 8], skin: SKINS[(k + 1) % 6] })), S, `${f} ${h}`, r));
  }
  if (on("hats")) {
    for (const hat of hatList) {
      r = row(`Hat: ${hat} over ${hairList.length === HAIR_MENU.length ? "every hairstyle" : "chosen hairstyles"}`);
      hairList.forEach((h, k) => show(pad(character({ ...base, hat, hair: h, hairColor: HAIR_COLORS[k % 3 ? 0 : 5] })), S, h, r));
    }
  }
  if (on("outfits")) {
    r = row("Outfits");
    OUTFIT_MENU.forEach((o, k) => show(pad(character({ ...base, outfit: o, top: TOP_COLORS[k], bag: k % 2 === 0, hair: "Short", skin: SKINS[k % 6] })), S, o, r));
    r = row("Stripes in several top colors (light tops get dark stripes)");
    for (const o of ["Vertical stripe", "Horizontal stripe"] as const) TOP_COLORS.forEach((c, k) => show(pad(character({ ...base, outfit: o, top: c, bag: k % 2 === 1, hair: "Short" })), S, `${o} ${k}`, r));
  }
  if (on("combos")) {
    r = row("Tricky combinations");
    const combos: Look[] = [
      { ...base, hair: "Afro", hat: "Cowboy", facialHair: "Beard" },
      { ...base, hair: "Locs", hat: "Santa", facialHair: "Mustache", skin: SKINS[4] },
      { ...base, hair: "Braids", hat: "Football helmet", facialHair: "Scruff", skin: SKINS[3] },
      { ...base, hair: "Long curls", hat: "Cat ears", skin: SKINS[5] },
      { ...base, hair: "Bald", hat: "Party hat", facialHair: "Beard", skin: SKINS[2] },
      { ...base, hair: "Bald", hat: "Beanie", facialHair: "Mustache", hairColor: HAIR_COLORS[1] },
      { ...base, hair: "Slick", hat: "Cap", facialHair: "Scruff" },
      { ...base, hair: "Wolf cut", hat: "Cowboy", outfit: "Vertical stripe", bag: false },
      { ...base, hair: "Long side part", hat: "Party hat", outfit: "Horizontal stripe", top: TOP_COLORS[5] },
      { ...base, hair: "Curly top", hat: "Cat ears", facialHair: "Beard", hairColor: HAIR_COLORS[2] },
      { ...base, hair: "Bun", hat: "Party hat", hairColor: HAIR_COLORS[3] },
      { ...base, hair: "Spiky", hat: "Football helmet", hairColor: HAIR_COLORS[5] },
    ];
    combos.forEach(l => show(pad(character(l)), S, `${l.hair} / ${l.hat} / ${l.facialHair ?? "None"}`, r));
  }
  if (on("moods")) { r = row("Moods");
  for (const m of ["fresh", "stinky", "hungry", "pooped"] as CharMood[]) for (const f of [0, 1]) show(pad(character(base, { mood: m, frame: f })), S, `${m} f${f}`, r);
  }
  if (on("skins")) { r = row("Skins");
  SKINS.forEach((s, k) => show(pad(character({ ...base, skin: s, hair: HAIRSTYLES[k], hairColor: HAIR_COLORS[(k + 3) % 8], top: TOP_COLORS[(k + 2) % 8] })), S, s, r)); }
  if (on("icons")) { r = row("Icons");
  show(appIcon(), 6, "app", r);
  for (const n of ICON_NAMES) show(icon(n), 4, n, r); }
}
if (params.has("town") || params.has("all")) {
  const n = Number(params.get("n") || 5);
  const members: TownMember[] = Array.from({ length: n }, (_, k) => ({
    id: `m${k}`, slot: k, status: k === n - 1 && n > 2 ? "bus" : "in", bars: [0, 1, 2, 3][k % 4], highlight: k === 1,
    look: { ...base, hair: HAIRSTYLES[(k * 4) % HAIRSTYLES.length], hairColor: HAIR_COLORS[k % 8], skin: SKINS[k % 6], outfit: OUTFITS[(k * 3) % OUTFITS.length], top: TOP_COLORS[(k + 1) % 8], hat: HATS[(k * 3) % HATS.length], facialHair: FACIAL_HAIRS[k % 4], bag: k % 2 === 0 },
  }));
  const phases = (params.get("phase") ? [params.get("phase")] : ["day", "night"]) as Phase[];
  for (const p of phases) { const r = row(`Town ${n} ${p}`); const t = drawTown(members, Number(params.get("f") || 2), p); show(t.grid, Number(params.get("ts") || 2), `${t.L.N}x${t.L.N}`, r); r.style.background = p === "night" ? "#22284d" : "#cfe8f4"; }
}
const res = pixelCheck();
const out = document.createElement("pre"); out.id = "check"; out.textContent = `pixel check ${res.ok ? "PASSED" : "FAILED"}: ${res.count} canvases ${res.problems.join("; ")}`; root.prepend(out);
