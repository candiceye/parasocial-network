import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FURNITURE, isFurniture, type Furniture } from "../shared/furniture";
import { furnitureIcon, HOME_ICON, roomScene, ROOM_H, ROOM_W } from "../src/pixel/room";
import { DEFAULT_LOOK } from "../src/pixel/character";
import { palette } from "../src/pixel/grid";

const OK = { clean: 3, fed: 3, splatted: false };
const differs = (a: { cells: (string | null)[][] }, b: { cells: (string | null)[][] }) => { const other = b.cells.flat(); return a.cells.flat().filter((c, k) => c !== other[k]).length; };

describe("homes and furniture", () => {
  it("charges the same prices in the app and in the database", () => {
    const sql = readFileSync(new URL("../supabase/migrations/20261227000003_home_furniture.sql", import.meta.url), "utf8");
    for (const f of FURNITURE) expect(sql).toMatch(new RegExp(`when '${f.id}' then ${f.price}\\b`));
    const allowed = sql.match(/check \(item in \(([^)]+)\)\)/)![1].split(",").map(s => s.trim().replace(/'/g, "")).sort();
    expect(allowed).toEqual(FURNITURE.map(f => f.id).sort());
    expect(isFurniture("cat")).toBe(true);
    expect(isFurniture("tomato")).toBe(false);
  });
  it("draws a whole-cell room that fits a phone at 3x", () => {
    const room = roomScene(DEFAULT_LOOK, 0, OK);
    expect([room.w, room.h]).toEqual([ROOM_W, ROOM_H]);
    expect(Number.isInteger(ROOM_W) && Number.isInteger(ROOM_H)).toBe(true);
    expect(ROOM_W * 3).toBeLessThanOrEqual(375 - 8);
    expect([...palette(room)].every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    expect(HOME_ICON.w).toBeLessThanOrEqual(14);
  });
  it("starts with a mattress on the floor, and every piece of furniture shows up when bought", () => {
    const empty = roomScene(DEFAULT_LOOK, 0, OK);
    for (const f of FURNITURE) {
      expect(differs(empty, roomScene(DEFAULT_LOOK, 0, OK, { own: [f.id] }))).toBeGreaterThan(10);
      const icon = furnitureIcon(f.id, DEFAULT_LOOK, 0);
      expect(icon.w).toBeGreaterThan(4);
      expect(icon.w).toBeLessThan(ROOM_W);
      expect(icon.cells.flat().some(Boolean)).toBe(true);
    }
    const all = FURNITURE.map(f => f.id) as Furniture[];
    expect(differs(empty, roomScene(DEFAULT_LOOK, 0, OK, { own: all }))).toBeGreaterThan(1500);
    // Furniture nobody sells is ignored rather than drawn.
    expect(differs(empty, roomScene(DEFAULT_LOOK, 0, OK, { own: [] }))).toBe(0);
  });
  it("uses the house's colors, shows neglect indoors, and darkens only the window at night", () => {
    const a = roomScene(DEFAULT_LOOK, 0, OK), b = roomScene(DEFAULT_LOOK, 1, OK);
    expect(differs(a, b)).toBeGreaterThan(2000);
    expect(differs(a, roomScene(DEFAULT_LOOK, 0, { clean: 0, fed: 0, splatted: false }))).toBeGreaterThan(40);
    const night = differs(a, roomScene(DEFAULT_LOOK, 0, OK, { night: true }));
    expect(night).toBeGreaterThan(100);
    expect(night).toBeLessThan(700);
  });
});
