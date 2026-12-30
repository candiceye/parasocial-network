import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { arranged, EMPTY_HOME, FURNITURE, inUse, isFurniture, slotOf, TV_CHANNELS, type Furniture, type HomeState } from "../shared/furniture";
import { furnitureIcon, HOME_ICON, roomScene, ROOM_H, ROOM_W } from "../src/pixel/room";
import { thingAt } from "../src/pixel/arrange";
import { DEFAULT_LOOK } from "../src/pixel/character";
import { palette } from "../src/pixel/grid";

const OK = { clean: 3, fed: 3, splatted: false };
type Cells = { cells: (string | null)[][] };
const differs = (a: Cells, b: Cells) => { const other = b.cells.flat(); return a.cells.flat().filter((c, k) => c !== other[k]).length; };
const home = (items: Furniture[], uses: HomeState["uses"] = {}, tv = 0): HomeState => ({ items, uses, tv });
const draw = (h: HomeState, frame = 0) => roomScene(DEFAULT_LOOK, 0, OK, { frame, ...arranged(h) });

describe("homes and furniture", () => {
  it("charges the same prices and uses the same spots in the app and in the database", () => {
    const sql = readFileSync(new URL("../supabase/migrations/20261227000004_home_rooms.sql", import.meta.url), "utf8");
    // The price list was replaced once, when walls and floors became free and more pets arrived.
    const latest = readFileSync(new URL("../supabase/migrations/20261227000005_free_walls_more_pets.sql", import.meta.url), "utf8");
    const price = latest.slice(latest.indexOf("function public.pn_furniture_price"), latest.indexOf("function public.use_furniture"));
    for (const f of FURNITURE) expect(f.price === 0, f.id).toBe(f.kind === "wall" || f.kind === "floor");
    for (const f of FURNITURE) expect(price).toMatch(new RegExp(`when '${f.id}' then ${f.price}\\b`));
    // Nothing is priced in the database that the app does not sell.
    expect([...price.matchAll(/when '([a-z_]+)' then/g)].map(m => m[1]).sort()).toEqual(FURNITURE.map(f => f.id).sort());
    const slot = sql.slice(sql.indexOf("function public.pn_furniture_slot"), sql.indexOf("alter table public.home_furniture"));
    for (const f of FURNITURE) {
      const listed = new RegExp(`item in \\(([^)]*'${f.id}'[^)]*)\\) then '(\\w+)'`).exec(slot)?.[2] ?? null;
      const prefixed = f.id.startsWith("wall_") ? "wall" : f.id.startsWith("floor_") ? "floor" : null;
      expect(listed ?? prefixed).toBe(f.slot);
    }
    expect(sql).toContain(`s.tv_channel % ${TV_CHANNELS} + 1`);
    expect(isFurniture("cat")).toBe(true);
    expect(isFurniture("tomato")).toBe(false);
  });
  it("draws a whole-cell room that fits a phone at 2x, the town's size", () => {
    const room = roomScene(DEFAULT_LOOK, 0, OK);
    expect([room.w, room.h]).toEqual([ROOM_W, ROOM_H]);
    expect(Number.isInteger(ROOM_W) && Number.isInteger(ROOM_H)).toBe(true);
    expect(ROOM_W * 2).toBeLessThanOrEqual(360 - 8);
    // Tall walls, like the houses outside: the room is as tall as it is wide, and at 2x it still fits between the
    // title and the buttons on a small phone (375 by 667 leaves 425 with the TV button showing).
    expect(ROOM_H).toBeGreaterThanOrEqual(ROOM_W);
    expect(ROOM_H * 2).toBeLessThanOrEqual(425);
    expect([...palette(room)].every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    expect(HOME_ICON.w).toBeLessThanOrEqual(14);
  });
  it("starts with a mattress on the floor, and everything in the shop shows up when bought", () => {
    const empty = draw(EMPTY_HOME);
    for (const f of FURNITURE) {
      // A wall or floor shows once it is picked; buying one picks it.
      expect(differs(empty, draw(home([f.id], f.slot ? { [f.slot]: f.id } : {}))), f.id).toBeGreaterThan(8);
      const icon = furnitureIcon(f.id, DEFAULT_LOOK, 0);
      expect(icon.w, f.id).toBeGreaterThan(4);
      expect(icon.w, f.id).toBeLessThan(ROOM_W);
      expect([...palette(icon)].every(c => /^#[0-9a-f]{6}$/.test(c)), f.id).toBe(true);
    }
    for (const kind of ["wall", "floor"] as const) expect(furnitureIcon(null, DEFAULT_LOOK, 0, kind).w).toBeGreaterThan(10);
    const all = FURNITURE.map(f => f.id) as Furniture[];
    expect(differs(empty, draw(home(all)))).toBeGreaterThan(3000);
    for (const h of [home(all), home(all, {}, 3)]) expect([...palette(draw(h))].every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
  });
  it("puts one thing out in each shared spot: the owner's pick, else the newest, else the default", () => {
    // Bought in this order, with no pick: the newest rug, lamp and sofa are out. Walls and floors stay default until picked.
    const h = home(["rug", "rug_check", "lamp_globe", "lamp", "sofa_low", "sofa_cord", "plant"]);
    expect(arranged(h)).toEqual({ own: ["rug_check", "lamp", "sofa_cord", "plant"], wall: null, floor: null, tv: 0, layout: {} });
    const picked = { ...h, uses: { rug: "rug", bedside: "lamp_globe", sofa: "sofa_low", wall: "wall_sky", floor: "floor_tile" } as HomeState["uses"] };
    expect(arranged(picked)).toEqual({ own: ["rug", "lamp_globe", "sofa_low", "plant"], wall: "wall_sky", floor: "floor_tile", tv: 0, layout: {} });
    // A pick for something not owned, or for the wrong spot, is ignored. Walls and floors are free, so any pick counts.
    expect(inUse(home(["rug"], { rug: "rug_check", sofa: "rug" }), "rug")).toBe("rug");
    expect(inUse(home([], { wall: "wall_dots", floor: "floor_tile" }), "wall")).toBe("wall_dots");
    expect(inUse(home([], { wall: "wall_dots", floor: "floor_tile" }), "floor")).toBe("floor_tile");
    expect(inUse(home([], { wall: "floor_tile" }), "wall")).toBeNull();
    expect(inUse(home(["rug"], { sofa: "rug" }), "sofa")).toBeNull();
    for (const f of FURNITURE) expect(slotOf(f.id)).toBe(f.slot);
    // Each choice really changes the picture.
    expect(differs(draw(h), draw(picked))).toBeGreaterThan(2000);
    expect(differs(draw(home(["wall_stripes"], { wall: "wall_stripes" })), draw(home(["wall_dots"], { wall: "wall_dots" })))).toBeGreaterThan(200);
  });
  it("shows the TV off or on one of five moving channels, only for someone who owns one", () => {
    expect(arranged(home([], {}, 3)).tv).toBe(0);
    const off = draw(home(["tv"]));
    const seen = new Set<string>();
    for (let channel = 1; channel <= TV_CHANNELS; channel++) {
      const a = draw(home(["tv"], {}, channel), 0), b = draw(home(["tv"], {}, channel), 3);
      expect(differs(off, a), `channel ${channel}`).toBeGreaterThan(60);
      expect(differs(a, b), `channel ${channel} moves`).toBeGreaterThan(0);
      seen.add(JSON.stringify(a.cells));
    }
    expect(seen.size).toBe(TV_CHANNELS);
    // Every cell that changes between off and on is one a tap calls the TV, wherever the TV stands and whichever way it faces.
    for (const spots of [undefined, { tv: { at: [0.06, 2.5] as [number, number], turn: true } }]) {
      const h = (tv: number): HomeState => ({ ...home(["tv"], {}, tv), spots });
      const dark = draw(h(0)), on = roomScene(DEFAULT_LOOK, 0, OK, { ...arranged(h(1)), owners: true });
      let screen = 0;
      for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) if (dark.cells[y][x] !== on.cells[y][x]) { screen++; expect(thingAt(on, x, y, ["tv"])).toBe("tv"); }
      expect(screen).toBeGreaterThan(100);
      expect(thingAt(on, 5, 5, ["tv"], 1)).toBeNull();
      expect(thingAt(on, ROOM_W / 2, ROOM_H - 20, ["tv"], 1)).toBeNull();
    }
  });
  it("uses the house's colors, shows neglect indoors, and darkens only the windows at night", () => {
    const a = roomScene(DEFAULT_LOOK, 0, OK), b = roomScene(DEFAULT_LOOK, 1, OK);
    expect(differs(a, b)).toBeGreaterThan(3000);
    expect(differs(a, roomScene(DEFAULT_LOOK, 0, { clean: 0, fed: 0, splatted: false }))).toBeGreaterThan(40);
    const night = differs(a, roomScene(DEFAULT_LOOK, 0, OK, { night: true }));
    // two tall windows and the small one over the door: a good deal of glass, and nothing else
    expect(night).toBeGreaterThan(1000);
    expect(night).toBeLessThan(2000);
    const day = roomScene(DEFAULT_LOOK, 0, OK), dark = roomScene(DEFAULT_LOOK, 0, OK, { night: true });
    const changed = new Set<string>();
    for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) if (day.cells[y][x] !== dark.cells[y][x]) changed.add(day.cells[y][x]!);
    expect([...changed].sort()).toEqual(["#cfe8f5", "#eef8fd"]);
    // Two windows in the left wall, each with two panes, and one small pane over the door: five patches of glass.
    const glass = day.cells.map(row => row.map(c => c === "#cfe8f5" || c === "#eef8fd")), panes: number[] = [];
    for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) {
      if (!glass[y][x]) continue;
      const todo = [[x, y]]; let left = x, size = 0; glass[y][x] = false;
      while (todo.length) { const [cx, cy] = todo.pop()!; size++; left = Math.min(left, cx); for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) if (glass[ny]?.[nx]) { glass[ny][nx] = false; todo.push([nx, ny]); } }
      // (a slanted frame line can cut off a cell or two of glass; a pane is far bigger)
      if (size > 20) panes.push(left);
    }
    expect(panes.length).toBe(5);
    expect(panes.filter(x => x < ROOM_W / 2).length).toBe(4);
  });
});
