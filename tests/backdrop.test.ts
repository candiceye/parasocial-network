import { describe, expect, it } from "vitest";
import { drawBackdrop } from "../src/pixel/backdrop";
import type { Phase } from "../shared/time";

const HEX = /^#[0-9a-f]{6}$/;
describe("town backdrop", () => {
  for (const phase of ["sunrise", "day", "afternoon", "night"] as Phase[]) {
    it(`${phase}: every cell is one solid color and the same input draws the same art`, () => {
      const shift = { far: -7, mid: -13, near: -23, y: 9 };
      const a = drawBackdrop(196, 381, phase, shift), b = drawBackdrop(196, 381, phase, shift);
      expect(a.w).toBe(196); expect(a.h).toBe(381);
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) expect(a.cells[y][x]).toMatch(HEX);
      expect(a.cells).toEqual(b.cells);
    });
  }
  it("also works for tiny and huge viewports", () => {
    expect(() => drawBackdrop(40, 60, "day", { far: 0, mid: 0, near: 0, y: -30 })).not.toThrow();
    expect(() => drawBackdrop(300, 600, "night", { far: 20, mid: 40, near: 60, y: 30 })).not.toThrow();
  });
});
