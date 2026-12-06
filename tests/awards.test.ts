import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, H, W, character, normalizeLook, overhead, type Look } from "../src/pixel/character";
import { headGrid } from "../src/pixel/portrait";

const hatted: Look = { ...DEFAULT_LOOK, hat: "Cowboy", outfit: "Jacket", bottom: "Long skirt" };
const filled = (row: (string | null)[]) => row.filter(Boolean).length;

describe("caretaker awards", () => {
  it("leaves an ordinary look alone", () => {
    expect(overhead(DEFAULT_LOOK)).toBeNull();
    expect(character({ ...DEFAULT_LOOK, award: undefined })).toEqual(character(DEFAULT_LOOK));
  });

  it("never saves an award with a look", () => {
    expect(normalizeLook({ ...DEFAULT_LOOK, award: "dunce" })).not.toHaveProperty("award");
  });

  it("puts the dunce cap and potato sack over any hat and outfit", () => {
    const plain = character({ ...DEFAULT_LOOK, award: "dunce" }), fancy = character({ ...hatted, award: "dunce" });
    expect([plain.w, plain.h]).toEqual([W, H]);
    // Same cap brim and same sack, whatever was worn underneath.
    expect(fancy.cells[2]).toEqual(plain.cells[2]);
    expect(fancy.cells.slice(13, 22)).toEqual(plain.cells.slice(13, 22));
    expect(fancy.cells[2].slice(2, 14).every(c => c === "#f2a3b3" || c === "#dc8b9d")).toBe(true);
    expect(fancy.cells[17]).toContain("#cfb083");
    // The cone continues above the sprite and narrows to its tip.
    const cone = overhead({ ...hatted, award: "dunce" })!;
    expect([cone.w, cone.h]).toEqual([W, 9]);
    expect(filled(cone.cells[0])).toBe(2);
    expect(filled(cone.cells[8])).toBeGreaterThan(filled(cone.cells[0]));
  });

  it("floats the crown one row above hair or a hat, without changing the outfit", () => {
    expect(character({ ...hatted, award: "crown" })).toEqual(character(hatted));
    expect(overhead({ ...DEFAULT_LOOK, award: "crown" })!.h).toBe(5);   // row 0 of a hatless sprite is the gap
    const over = overhead({ ...hatted, award: "crown" })!;
    expect(over.h).toBe(6);
    expect(filled(over.cells[5])).toBe(0);
    expect(filled(over.cells[4])).toBe(8);
  });

  it("fits the award inside a portrait tile", () => {
    for (const award of ["crown", "dunce"] as const) {
      const g = headGrid({ ...hatted, award }, null, null);
      expect([g.w, g.h]).toEqual([24, 24]);
      expect(filled(g.cells[0])).toBeGreaterThan(0);
    }
  });
});
