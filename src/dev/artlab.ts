import { paint, pixelCheck } from "../pixel/canvas";
import { character, HAIRSTYLES, HAIR_MENU, FACIAL_HAIRS, OUTFIT_MENU, HATS, OUTFITS, SKINS, HAIR_COLORS, TOP_COLORS, type Look } from "../pixel/character";
import { APEX_CUT, CAR_GAP, carCycle, layout, drawTown, type TownMember } from "../pixel/town";
import { drawBackdrop, meadowLine } from "../pixel/backdrop";
import { blank, stamp, type Grid } from "../pixel/grid";
import { appIcon, icon, ICON_NAMES, meterGrid, METER_THEMES } from "../pixel/icons";
import { headGrid } from "../pixel/portrait";
import { tileScene } from "../ui/Pixel";
import type { Health } from "../../shared/health";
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

if (!params.has("town") && !params.has("car") && !params.has("phone")) {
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
  if (on("health")) {
    // Fed is the face, Clean is the dirt. Rows are Clean 3 to 0, columns are Fed 3 to 0 (Clean 3 + Fed 3 is shiny).
    const faces = [3, 2, 1, 0], dirts = [3, 2, 1, 0];
    const look = base;
    for (const f of [0, 2]) {
      r = row(`Health matrix, frame ${f}: rows Clean 3, 2, 1, 0 (sparkles, none, stink, poop), columns Fed 3, 2, 1, 0 (happy, smile, flat, frown)`);
      for (const c of dirts) for (const fed of faces) show(tileScene(look, { health: { clean: c, fed, splatted: false }, frame: f, w: 56, h: 50 }), 3, `clean ${c} fed ${fed}${c === 3 && fed === 3 ? " shiny" : ""}`, r);
    }
    r = row("Splat on top of each Clean level (a tomato always leaves Clean below 3)");
    for (const c of [2, 1, 0]) for (const fed of [3, 1, 0]) show(tileScene(look, { health: { clean: c, fed, splatted: true }, frame: 1, w: 56, h: 50 }), 3, `splat clean ${c} fed ${fed}`, r);
    r = row("Portraits (head and shoulders): Clean 3 to 0 by Fed 3 to 0, then splat");
    for (const c of dirts) for (const fed of faces) show(headGrid(look, { clean: c, fed, splatted: false }, "#efe6d4", 1), 5, `clean ${c} fed ${fed}`, r);
    for (const h of [{ clean: 2, fed: 3 }, { clean: 1, fed: 1 }, { clean: 0, fed: 0 }].map(x => ({ ...x, splatted: true }) as Health)) show(headGrid(look, h, "#efe6d4", 1), 5, `splat ${h.clean}/${h.fed}`, r);
    r = row("Portraits on the app icon yellow, every skin and hair color");
    SKINS.forEach((sk, k) => show(headGrid({ ...base, skin: sk, hairColor: HAIR_COLORS[k % 8] }, { clean: 3, fed: 3, splatted: false }, "#ffcf5a", k), 5, `shiny ${k}`, r));
    r = row("Face closeups at 12x scale (shiny grin, happy, smile, flat, frown)");
    for (const [name, fed, clean] of [["grin", 3, 3], ["happy", 3, 2], ["smile", 2, 2], ["flat", 1, 2], ["frown", 0, 2]] as const) show(pad(headGrid({ ...base, hair: "Short" }, { clean, fed, splatted: false }, "#efe6d4", 0)), 12, name, r);
    r = row("Meters in every time of day (Clean and Fed, 0 to 3)");
    for (const [phase, theme] of Object.entries(METER_THEMES)) {
      const card = document.createElement("div"); card.style.cssText = `padding:8px;display:grid;gap:6px;background:${phase === "night" ? "#363d74" : phase === "sunrise" ? "#fbefec" : phase === "afternoon" ? "#fbf3e0" : "#fffaf0"}`;
      r.appendChild(card);
      for (const kind of ["clean", "fed"] as const) for (const v of [3, 2, 1, 0]) show(meterGrid(kind, v, theme), 3, `${phase} ${kind} ${v}`, card);
    }
  }
  if (on("skins")) { r = row("Skins");
  SKINS.forEach((s, k) => show(pad(character({ ...base, skin: s, hair: HAIRSTYLES[k % HAIRSTYLES.length], hairColor: HAIR_COLORS[(k + 3) % 8], top: TOP_COLORS[(k + 2) % 8] })), S, s, r)); }
  if (on("icons")) { r = row("Icons");
  show(appIcon(), 6, "app", r);
  for (const n of ICON_NAMES) show(icon(n), 4, n, r); }
}
const busCount = Number(params.get("bus") ?? 1);   // ?bus=3: the last three people wait at the bus stop
const atStop = (k: number, n: number) => n > 2 && k >= n - busCount;
const townMembers = (n: number): TownMember[] => Array.from({ length: n }, (_, k) => ({
  id: `m${k}`, slot: k, status: atStop(k, n) ? "bus" : "in", health: atStop(k, n) ? null : [{ clean: 3, fed: 3 }, { clean: 1, fed: 2 }, { clean: 0, fed: 0 }, { clean: 2, fed: 1 }, { clean: 2, fed: 3 }, { clean: 1, fed: 0 }][k % 6] as Health, highlight: k === 1,
  look: { ...base, hair: HAIRSTYLES[(k * 4) % HAIRSTYLES.length], hairColor: HAIR_COLORS[k % 8], skin: SKINS[k % 6], outfit: OUTFITS[(k * 3) % OUTFITS.length], top: TOP_COLORS[(k + 1) % 8], hat: HATS[(k * 3) % HATS.length], facialHair: FACIAL_HAIRS[k % 4], bag: k % 2 === 0 },
}));
const phaseList = (dflt: string[]) => (params.get("phase") ? [params.get("phase")] : dflt) as Phase[];
const bgOf = (p: Phase) => (p === "night" ? "#22284d" : "#cfe8f4");
if (params.has("town") || params.has("all")) {
  const n = Number(params.get("n") || 5), members = townMembers(n);
  for (const p of phaseList(["day", "night"])) { const r = row(`Town ${n} ${p}`); const t = drawTown(members, Number(params.get("f") || 2), p, undefined, params.get("style") === "tower" ? "tower" : "lady", { busStop: params.get("stop") === "v1" ? "v1" : "v2" });
    let out = t.grid;
    const crop = params.get("crop")?.split(",").map(Number);   // ?crop=x,y,w,h zooms into part of the town
    if (crop && crop.length === 4) { out = blank(crop[2], crop[3], bgOf(p)); for (let y = 0; y < crop[3]; y++) for (let x = 0; x < crop[2]; x++) { const v = t.grid.cells[crop[1] + y]?.[crop[0] + x]; if (v) out.cells[y][x] = v; } }
    show(out, Number(params.get("ts") || 2), `${t.L.N}x${t.L.N}`, r); r.style.background = bgOf(p); }
}
// ?car&n=8&cs=8 zooms in on the car at chosen frames (?cf=10,40,...) or at one frame per pose
if (params.has("car")) {
  const n = Number(params.get("n") || 8), cs = Number(params.get("cs") || 8), members = townMembers(n);
  let frames = (params.get("cf") || "").split(",").filter(Boolean).map(Number);
  if (!frames.length) {
    const N = layout(members).N, leg = (carCycle(N) - CAR_GAP) / 2;
    frames = [44, leg - 12, leg - 1, leg, leg + 12, 2 * leg - 44, 2 * leg];
  }
  for (const p of phaseList(["day", "night"])) {
    const r = row(`Car ${p}, ${n} homes`);
    for (const f of frames) {
      const t = drawTown(members, f, p), c = t.car;
      const W = 76, H = 60, o = blank(W, H, bgOf(p));
      const x0 = Math.round(c.x - W / 2), y0 = Math.round(c.y - H / 2 - 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = t.grid.cells[y0 + y]?.[x0 + x]; if (v) o.cells[y][x] = v; }
      show(o, cs, `f${f} ${c.pose.visible ? c.pose.heading : "gap"}${c.pose.brake ? " brake" : ""}`, r);
    }
  }
}
// ?phone&n=9&bus=3&bg=sf&stop=v2: backdrop and town together at phone size (390 x 844 at 2x),
// framed like the app's first view. ?pan=dx,dy moves the camera in cells.
if (params.has("phone")) {
  const n = Number(params.get("n") || 9), members = townMembers(n);
  const vw = 196, vh = 423;
  for (const p of phaseList(["day", "night"])) {
    const r = row(`Phone ${p}`); r.style.background = bgOf(p);
    const t = drawTown(members, 2, p, undefined, "lady", { busStop: params.get("stop") === "v1" ? "v1" : "v2" });
    const [dx, dy] = (params.get("pan") || "0,0").split(",").map(Number);
    const cam = { x: Math.floor(vw / 2) - t.L.OX + dx, y: meadowLine(vh) - t.L.OY - APEX_CUT + dy };
    const g = drawBackdrop(vw, vh, p, cam, Number(params.get("tick") ?? 3), (params.get("bg") === "city" ? "city" : "sf"));
    if (!params.has("bgonly")) for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) { const c = t.grid.cells[y - cam.y]?.[x - cam.x]; if (c) g.cells[y][x] = c; }   // ?bgonly: the backdrop alone
    show(g, Number(params.get("ts") || 2), `${params.get("bg") || "city"} / bus stop ${params.get("stop") || "v1"}`, r);
  }
}
const res = pixelCheck();
const out = document.createElement("pre"); out.id = "check"; out.textContent = `pixel check ${res.ok ? "PASSED" : "FAILED"}: ${res.count} canvases ${res.problems.join("; ")}`; root.prepend(out);
