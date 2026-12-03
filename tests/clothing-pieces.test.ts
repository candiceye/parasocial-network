import { describe, expect, it } from "vitest";
import { avatarKey, lookFromKey, healthFromKey } from "../shared/avatar-icon";
import { BOTTOMS, BOTTOM_COLORS, HAT_COLOR_OPTIONS, DEFAULT_LOOK, OUTFITS, character, getBottomColor, getBottomType, getHatColor, materialMap, normalizeLook, type Look } from "../src/pixel/character";

const look: Look = { ...DEFAULT_LOOK, hair: "Bald", hat: "Beanie", outfit: "Tee", bottom: "Pants", top: "#c95660", hatColor: "#458f88", bottomColor: "#3e4e7c" };

describe("independent clothing pieces", () => {
  it("keeps existing color defaults selectable without assigning new fields to old saved looks", () => {
    for (const outfit of OUTFITS) {
      const old = { ...DEFAULT_LOOK, outfit };
      expect(normalizeLook(old)).toEqual(old);
      expect(BOTTOM_COLORS).toContain(getBottomColor(old));
      expect(BOTTOMS).toContain(getBottomType(old));
      expect(HAT_COLOR_OPTIONS).toContain(getHatColor(old));
    }
    expect(BOTTOM_COLORS).toContain("#ffffff");
  });

  it("changes only the selected region when recoloring each piece", () => {
    const base = character(look).cells;
    const hat = character({ ...look, hatColor: "#813d55" }).cells;
    expect(hat.slice(7)).toEqual(base.slice(7));
    expect(hat.slice(0, 7)).not.toEqual(base.slice(0, 7));
    const bottom = character({ ...look, bottomColor: "#a5d8a4" }).cells;
    expect(bottom.slice(0, 19)).toEqual(base.slice(0, 19));
    expect(bottom.slice(19, 22)).not.toEqual(base.slice(19, 22));
    const top = character({ ...look, top: "#c5aef0" }).cells;
    expect(top.slice(0, 7)).toEqual(base.slice(0, 7));
    expect(top.slice(19)).toEqual(base.slice(19));
    expect(top.slice(13, 19)).not.toEqual(base.slice(13, 19));
  });

  it("renders distinct lower-body cuts for every top without changing the upper body", () => {
    for (const outfit of OUTFITS) {
      const maps = BOTTOMS.map(bottom => materialMap({ ...look, outfit, bottom }));
      expect(new Set(maps.map(m => JSON.stringify(m.slice(19, 22))))).toHaveLength(BOTTOMS.length);
      for (const m of maps) expect(m.slice(0, 18)).toEqual(maps[0].slice(0, 18));
      for (const bottom of BOTTOMS) expect(() => character({ ...look, outfit, bottom })).not.toThrow();
    }
    const briefs = materialMap({ ...look, bottom: "Tighty whities", outfit: "Crop top + shorts" });
    expect(briefs[18].slice(4, 12)).toEqual(Array(8).fill("A"));
    expect(briefs[21].filter(k => k === "L")).toHaveLength(6);
  });

  it("persists independent pieces through normalization and public avatar keys, including health", () => {
    for (const bottom of BOTTOMS) for (const hatColor of HAT_COLOR_OPTIONS) {
      const edited = { ...look, bottom, hatColor };
      expect(normalizeLook(edited)).toEqual(edited);
      const key = avatarKey(edited, { clean: 2, fed: 1, splatted: true });
      expect(lookFromKey(key)).toEqual(edited);
      expect(healthFromKey(key)).toEqual({ clean: 2, fed: 1, splatted: true });
      expect(character(lookFromKey(key)!).cells).toEqual(character(edited).cells);
    }
    for (const patch of [{ bottom: "Skirt" as const }, { hatColor: "#813d55" }, { bottomColor: "#ffffff" }]) {
      const edited = { ...DEFAULT_LOOK, ...patch };
      expect(lookFromKey(avatarKey(edited))).toEqual(edited);
    }
  });


  it("preserves footwear choices in saved looks and avatar keys, changing only the feet", () => {
    const original = character(look).cells;
    for (const shoes of [true, false]) for (const shoeColor of ["#ffffff", "#c95660", "#292635"]) {
      const edited = { ...look, shoes, shoeColor };
      expect(normalizeLook(edited)).toEqual(edited);
      expect(lookFromKey(avatarKey(edited))).toEqual(edited);
      expect(character(edited).cells.slice(0, 22)).toEqual(original.slice(0, 22));
    }
    const bare = character({ ...look, shoes: false }).cells;
    expect(bare[22][4]).toBe(look.skin);
    expect(bare.slice(22)).not.toEqual(original.slice(22));
    expect(character({ ...look, bottom: "Long skirt", shoes: false }).cells).toEqual(character({ ...look, bottom: "Long skirt", shoes: true }).cells);
    expect(normalizeLook({ ...DEFAULT_LOOK, shoes: "yes", shoeColor: "invalid" })).toEqual(DEFAULT_LOOK);
  });

  it("drops invalid saved options and rejects invalid extended keys", () => {
    expect(normalizeLook({ ...DEFAULT_LOOK, bottom: "invalid", hatColor: "bad", bottomColor: "bad" })).toEqual(DEFAULT_LOOK);
    const key = avatarKey(DEFAULT_LOOK);
    for (const extension of ["!ffffff.6.ffffff", "!zzzzzz.1.ffffff", "!000001.1.ffffff", "!0.1.000001", "!0.1", "!0.1.0.0"]) {
      expect(lookFromKey(key + extension)).toBeNull();
    }
  });
});
