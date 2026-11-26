import { describe, expect, it } from "vitest";
import { drawBackdrop } from "../src/pixel/backdrop";
import type { Phase } from "../shared/time";

const HEX = /^#[0-9a-f]{6}$/;
describe("town backdrop", () => {
  for (const phase of ["sunrise", "day", "afternoon", "night"] as Phase[]) {
    it(`${phase}: every cell is one solid color and the same input draws the same art`, () => {
      const cam = { x: -23, y: 9 };
      const a = drawBackdrop(196, 381, phase, cam, 3), b = drawBackdrop(196, 381, phase, cam, 3);
      expect(a.w).toBe(196); expect(a.h).toBe(381);
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) expect(a.cells[y][x]).toMatch(HEX);
      expect(a.cells).toEqual(b.cells);
    });
  }
  it("also works for tiny and huge viewports", () => {
    expect(() => drawBackdrop(40, 60, "day", { x: 0, y: -30 }, 0)).not.toThrow();
    expect(() => drawBackdrop(300, 600, "night", { x: -80, y: 30 }, 9)).not.toThrow();
  });
});
