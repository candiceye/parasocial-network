import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { arranged, canRecolor, FURNITURE, FURNITURE_COLORS, isColor, spotOf, type Furniture, type HomeLayout, type HomeState, type Spot } from "../shared/furniture";
import { cameIn, furnitureIcon, hangs, placed, roomScene, ROOM_H, ROOM_W, TILES, WALL_TAKEN } from "../src/pixel/room";
import { dragged, fits, nearest, pieces, thingAt, turned } from "../src/pixel/arrange";
import { DEFAULT_LOOK } from "../src/pixel/character";
import { palette } from "../src/pixel/grid";

const OK = { clean: 3, fed: 3, splatted: false };
const THINGS = FURNITURE.filter(f => f.kind === "furniture" || f.kind === "pet").map(f => f.id) as Furniture[];
/** Everything that can be out at once, with one rug, one bedside lamp and one sofa. */
const full = (rug: Furniture, lamp: Furniture, sofa: Furniture | null) => THINGS.filter(id => { const key = spotOf(id); return key === id && id !== "rug" ? true : id === rug || id === lamp || id === sofa; });
const ALL = full("rug", "lamp", "sofa_cord");
const cellsOf = (id: Furniture, own: readonly Furniture[], layout: HomeLayout = {}) => {
  const room = roomScene(DEFAULT_LOOK, 0, OK, { own, layout, owners: true }), out: string[] = [];
  for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) if (room.own![y][x] === id) out.push(`${x},${y}`);
  return out;
};
const twelfths = (v: number) => Math.abs(v * 12 - Math.round(v * 12)) < 1e-3;

describe("rearranging a home", () => {
  it("lets everything be picked up but the pets that ride on something", () => {
    expect(pieces([])).toEqual(["bed"]);
    expect(pieces(ALL).sort()).toEqual(ALL.filter(id => !["cat_black", "cat_grey", "dog_maltipoo"].includes(id)).sort());
    // With no sofa to sit on, the maltipoo is on the floor and moves by itself.
    expect(pieces(["dog_maltipoo", "wall_sky", "floor_tile"] as Furniture[])).toEqual(["bed", "dog_maltipoo"]);
    // Tapping the black cat or the maltipoo picks up what they sit on.
    const room = roomScene(DEFAULT_LOOK, 0, OK, { own: ALL, owners: true });
    const owners = new Set(room.own!.flat().filter(Boolean));
    expect([...owners].sort()).toEqual(pieces(ALL).sort());
  });

  it("starts every home out with nothing standing in anything else", () => {
    for (const rug of ["rug", "rug_check"] as const) for (const lamp of ["lamp", "lamp_globe"] as const) for (const sofa of ["sofa_curvy", "sofa_low", "sofa_cord", null] as const) {
      const own = full(rug, lamp, sofa);
      for (const id of pieces(own)) expect(fits(id, {}, own), `${id} with ${sofa}`).toBe(true);
    }
  });

  it("moves things by whole cells and keeps them in the room", () => {
    for (const id of pieces(ALL)) for (const [dx, dy] of [[7, 3], [-13, 9], [40, -22], [-300, 300], [300, 300], [0, -300]]) {
      const to = dragged(id, undefined, dx, dy), { rect, dx: cx, dy: cy } = placed(id, to), base = placed(id, { turn: to.turn }).rect;
      expect(rect[0] >= -1e-6 && rect[2] >= -1e-6 && rect[1] <= TILES + 1e-6 && rect[3] <= TILES + 1e-6, `${id} ${dx},${dy}`).toBe(true);
      expect(twelfths(rect[0] - base[0]) && twelfths(rect[2] - base[2]), `${id} ${dx},${dy}`).toBe(true);
      expect(Number.isInteger(cx) && Number.isInteger(cy)).toBe(true);
    }
    // The drawing follows the finger: 24 cells across and 12 down is one tile along the right wall.
    const to = dragged("plant", undefined, -24, 12);
    expect(to.turn).toBe(false);
    expect(to.at![1] - placed("plant", undefined).rect[2]).toBeCloseTo(1);
    const before = cellsOf("plant", ["plant"]), after = cellsOf("plant", ["plant"], { plant: to });
    expect(after).toEqual(before.map(c => { const [x, y] = c.split(",").map(Number); return `${x - 24},${y + 12}`; }));
    // A drag of nothing leaves it where it was, and a second drag starts from where the first one ended.
    expect(placed("tank", dragged("tank", undefined, 0, 0)).rect).toEqual(placed("tank", undefined).rect);
    const once = dragged("tank", undefined, 12, 6), twice = dragged("tank", once, 12, 6);
    expect(twice.at![0] - placed("tank", undefined).rect[0]).toBeCloseTo(1);
    expect(twice.at![1]).toBeCloseTo(placed("tank", undefined).rect[2]);
  });

  it("keeps things on the floor out of each other and off the resident, with rugs under everything", () => {
    const own = ALL, at = (id: Furniture, spot: Spot) => fits(id, { [id]: spot }, own);
    expect(at("sofa_cord", { at: [0.06, 0.5] })).toBe(false);          // in the bed
    expect(at("sofa_cord", { at: [1.2, 2.4] })).toBe(false);           // where the orange cat sits
    expect(at("plant", { at: [1.9, 1.8] })).toBe(false);               // on the resident
    expect(at("plant", { at: [2.2, 2.9] })).toBe(true);
    expect(at("rug", { at: [0, 0] })).toBe(true);                      // a rug lies under the bed and the tank
    expect(at("rug", { at: [1.4, 1.3], turn: true })).toBe(true);
    // Moving one thing out of the way makes room for another.
    const cleared: HomeLayout = { dog_wiener: { at: [2.9, 3.1] }, cat: { at: [3.0, 2.2] } };
    expect(fits("tank", { ...cleared, tank: { at: [1.1, 2.6] } }, own)).toBe(true);
    expect(fits("tank", { tank: { at: [1.1, 2.6] } }, own)).toBe(false);
  });

  it("slides wall things along either wall, but not over the windows or the door", () => {
    const own: Furniture[] = ["picture", "shelf", "lamp_donut"];
    // The framed heart comes past the windows. Sliding it toward the corner crosses both windows, then the bare wall, then the corner.
    let free = 0, taken = 0, right = 0;
    for (let dx = 0; dx <= 160; dx += 2) {
      const to = dragged("picture", undefined, dx, 0), ok = fits("picture", { picture: to }, own);
      if (to.turn) { right++; expect(to.at![1]).toBe(0); } else expect(to.at![0]).toBe(0);
      if (ok) free++; else taken++;
    }
    expect(free).toBeGreaterThan(10); expect(taken).toBeGreaterThan(20); expect(right).toBeGreaterThan(5);
    for (const [a, b] of WALL_TAKEN.left) expect(fits("picture", { picture: { at: [0, (a + b) / 2] } }, own)).toBe(false);
    expect(fits("picture", { picture: { at: [0, 0.2] } }, own)).toBe(false);   // the donut lamp hangs there
    expect(fits("picture", { picture: { at: [0, 0.2] } }, ["picture", "shelf"])).toBe(true);
    // On the right wall, the door and its light switch are kept clear.
    expect(fits("picture", { picture: { at: [2.9, 0], turn: true } }, own)).toBe(false);
    expect(fits("picture", { picture: { at: [1.9, 0], turn: true } }, own)).toBe(true);
    expect(fits("picture", { picture: { at: [0.5, 0], turn: true } }, own)).toBe(false);   // the bookshelf hangs there
    // Turning a wall thing moves it to the other wall. The bookshelf is too wide for the wall with the windows.
    const heart = turned("picture", {}, own)!;
    expect(heart.turn).toBe(true); expect(heart.at![1]).toBe(0);
    expect(fits("picture", { picture: heart }, own)).toBe(true);
    expect(turned("shelf", {}, own)).toBeNull();
    expect(turned("lamp_donut", {}, own)!.turn).toBe(true);
    // Hung on the other wall, it is the same picture, mirrored.
    expect(cellsOf("picture", ["picture"], { picture: heart }).length).toBe(cellsOf("picture", ["picture"]).length);
  });

  it("turns a thing about its own middle, onto the nearest place it fits", () => {
    for (const id of pieces(ALL).filter(id => !hangs(id))) {
      const to = turned(id, {}, ALL);
      expect(to, id).not.toBeNull();
      expect(to!.turn, id).toBe(true);
      expect(fits(id, { [id]: to! }, ALL), id).toBe(true);
      const was = placed(id, undefined).rect, now = placed(id, to!).rect;
      // (a square thing stays put; a long one swings round and may have to shift to fit)
      expect(Math.abs((was[0] + was[1]) / 2 - (now[0] + now[1]) / 2), id).toBeLessThan(1.3);
      expect(now[1] - now[0]).toBeCloseTo(was[3] - was[2]);
      // Turning back is always possible too.
      expect(turned(id, { [id]: to! }, ALL)!.turn, id).toBe(false);
    }
    // Out in the open, a turned thing stays right where it was (against a wall it has to step out a little).
    const open: HomeLayout = { tank: { at: [1.5, 2.5] } };
    const alone = turned("tank", open, ["tank"])!, a = placed("tank", open.tank).rect, b = placed("tank", alone).rect;
    expect(Math.abs((a[0] + a[1]) / 2 - (b[0] + b[1]) / 2)).toBeLessThan(0.05);
    expect(Math.abs((a[2] + a[3]) / 2 - (b[2] + b[3]) / 2)).toBeLessThan(0.05);
    // The nearest free place for something set down inside the bed is beside the bed.
    const moved = nearest("plant", { at: [0.3, 0.9] }, {}, ALL)!;
    expect(fits("plant", { plant: moved }, ALL)).toBe(true);
    expect(Math.hypot(moved.at![0] - 0.3, moved.at![1] - 0.9)).toBeLessThan(0.8);
  });

  it("remembers a shared spot's place for whichever thing is out, and each thing's own color", () => {
    const spots = { sofa: { at: [0.06, 0.92] as [number, number], turn: false }, bed: { at: [0.62, 0.06] as [number, number], turn: true } };
    const h = (items: Furniture[], uses: HomeState["uses"] = {}): HomeState => ({ items, uses, tv: 0, spots, colors: { sofa_cord: "#ec8b3f" } });
    expect(spotOf("sofa_low")).toBe("sofa"); expect(spotOf("lamp_globe")).toBe("bedside"); expect(spotOf("rug_check")).toBe("rug"); expect(spotOf("tv")).toBe("tv");
    expect(arranged(h(["sofa_cord", "sofa_low"], { sofa: "sofa_cord" })).layout).toEqual({ sofa_cord: { ...spots.sofa, color: "#ec8b3f" }, bed: spots.bed });
    // Swapping sofas keeps the place and not the color. The mattress moves as the bed, before any bed is bought.
    expect(arranged(h(["sofa_cord", "sofa_low"], { sofa: "sofa_low" })).layout).toEqual({ sofa_low: spots.sofa, bed: spots.bed });
    const draw = (home: HomeState) => roomScene(DEFAULT_LOOK, 0, OK, arranged(home));
    const differs = (a: { cells: unknown[][] }, b: { cells: unknown[][] }) => { const other = b.cells.flat(); return a.cells.flat().filter((c, k) => c !== other[k]).length; };
    expect(differs(draw({ items: [], uses: {}, tv: 0 }), draw({ items: [], uses: {}, tv: 0, spots }))).toBeGreaterThan(300);
    expect(differs(draw(h(["sofa_cord"])), draw({ ...h(["sofa_cord"]), colors: {} }))).toBeGreaterThan(200);
  });

  it("recolors furniture in any of the colors, and nothing else", () => {
    expect(FURNITURE_COLORS.length).toBe(17);
    expect(new Set(FURNITURE_COLORS).size).toBe(17);
    for (const c of FURNITURE_COLORS) expect(isColor(c)).toBe(true);
    for (const bad of ["red", "#fff", "#GGGGGG", "#EC8B3F", null, 7]) expect(isColor(bad)).toBe(false);
    for (const f of FURNITURE) {
      expect(canRecolor(f.id), f.id).toBe(f.kind === "furniture");
      // The database tells pets apart by their names.
      expect(/^(cat|dog_)/.test(f.id), f.id).toBe(f.kind === "pet");
      if (!canRecolor(f.id)) continue;
      expect(isColor(cameIn(f.id, DEFAULT_LOOK, 0)), f.id).toBe(true);
      const plain = furnitureIcon(f.id, DEFAULT_LOOK, 0);
      for (const c of FURNITURE_COLORS) {
        const icon = furnitureIcon(f.id, DEFAULT_LOOK, 0, null, c);
        expect([...palette(icon)].every(isColor), `${f.id} ${c}`).toBe(true);
        expect([icon.w, icon.h], `${f.id} ${c}`).toEqual([plain.w, plain.h]);
      }
      // A new color shows.
      expect(JSON.stringify(furnitureIcon(f.id, DEFAULT_LOOK, 0, null, "#44608a").cells), f.id).not.toBe(JSON.stringify(plain.cells));
    }
  });

  it("marks the thing that is picked up: green where it fits, red where it does not", () => {
    const plain = roomScene(DEFAULT_LOOK, 0, OK, { own: ALL }), held = roomScene(DEFAULT_LOOK, 0, OK, { own: ALL, pick: "tank" });
    const stuck = roomScene(DEFAULT_LOOK, 0, OK, { own: ALL, layout: { tank: { at: [0.06, 0.5] } }, pick: "tank", blocked: true });
    expect(palette(plain).has("#a8e6b4")).toBe(false);
    expect(palette(held).has("#a8e6b4")).toBe(true); expect(palette(held).has("#f0626e")).toBe(true);
    expect(palette(stuck).has("#f7a396")).toBe(true); expect(palette(stuck).has("#a8e6b4")).toBe(false);
    // A tap a few cells off a small thing still finds it; a tap on bare floor finds nothing.
    const room = roomScene(DEFAULT_LOOK, 0, OK, { own: ["plant"], owners: true }), [x, y] = cellsOf("plant", ["plant"])[0].split(",").map(Number);
    expect(thingAt(room, x, y - 3, ["plant"], 4)).toBe("plant");
    expect(thingAt(room, x, y - 3, ["plant"])).toBeNull();
    expect(thingAt(room, ROOM_W / 2, ROOM_H - 30, ["plant", "bed"], 4)).toBeNull();
  });

  it("keeps the same names for places in the app and in the database", () => {
    const sql = readFileSync(new URL("../supabase/migrations/20261228000001_home_layout.sql", import.meta.url), "utf8");
    const shared = [...new Set(THINGS.map(spotOf).filter((key, k) => key !== THINGS[k] || key === "rug"))].sort();
    expect(shared).toEqual(["bedside", "rug", "sofa"]);
    expect(sql).toContain("spot in ('rug', 'bedside', 'sofa')");
    expect(sql).toContain(`between 0 and ${TILES}`);
    expect(sql).toContain("color !~ '^#[0-9a-f]{6}$'");
  });
});
