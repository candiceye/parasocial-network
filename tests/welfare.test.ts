import { describe, expect, it } from "vitest";
import { welfareDays, welfareState } from "../shared/welfare";
import { drawTown, type TownMember } from "../src/pixel/town";
import { SIREN, WELFARE_TAP } from "../src/pixel/dog";
import { DEFAULT_LOOK } from "../src/pixel/character";

const members: TownMember[] = Array.from({ length: 6 }, (_, slot) => ({ id: `p${slot}`, slot, look: DEFAULT_LOOK, status: "in", health: { clean: 3, fed: 3, splatted: false } }));
const count = (grid: { cells: (string | null)[][] }, colors: string[]) => grid.cells.flat().filter(c => c && colors.includes(c)).length;
const owned = (grid: { own?: (string | null)[][] }, id: string) => (grid.own ?? []).flat().filter(o => o === id).length;

describe("welfare dogs", () => {
  it("says what the ward is and for how long", () => {
    expect(welfareState({ stinky: true, hungry: false })).toBe("stinky");
    expect(welfareState({ stinky: false, hungry: true })).toBe("hungry");
    expect(welfareState({ stinky: true, hungry: true })).toBe("stinky and hungry");
    expect(welfareState({ stinky: true, hungry: true }, "or")).toBe("stinky or hungry");
    const now = Date.parse("2026-12-27T12:00:00Z"), ago = (h: number) => new Date(now - h * 3600e3).toISOString();
    expect(welfareDays(ago(26), now)).toBe("1 day");
    expect(welfareDays(ago(50), now)).toBe("2 days");
    expect(welfareDays(ago(2), now)).toBe("1 day");
  });
  it("draws three tappable dogs at each visited home, on both streets, and nothing otherwise", () => {
    const plain = drawTown(members, 4, "day", null);
    expect(owned(plain.grid, WELFARE_TAP + "p0")).toBe(0);
    expect(count(plain.grid, Object.values(SIREN))).toBe(0);
    expect(drawTown(members, 4, "day", null, "lady", { busStop: "v2", welfare: [] }).grid.cells).toEqual(plain.grid.cells);
    const visited = drawTown(members, 4, "day", null, "lady", { busStop: "v2", welfare: ["p0", "p1", "gone"] });
    for (const id of ["p0", "p1"]) expect(owned(visited.grid, WELFARE_TAP + id)).toBeGreaterThan(300);
    expect(owned(visited.grid, WELFARE_TAP + "gone")).toBe(0);
    // Each of the six dogs shows one lit siren half (4 cells) and one unlit half.
    expect(count(visited.grid, [SIREN.red, SIREN.blue])).toBe(6 * 4);
    expect(count(visited.grid, [SIREN.redOff, SIREN.blueOff])).toBe(6 * 4);
    // Residents keep their own tap cells.
    expect(owned(visited.grid, "p0")).toBeGreaterThan(0);
  });
  it("swaps the lit siren half slowly, and lights the ground only at night", () => {
    const at = (frame: number, phase: "day" | "night") => drawTown(members, frame, phase, null, "lady", { busStop: "v2", welfare: ["p2"] }).grid;
    const reds = (frame: number) => count(at(frame, "day"), [SIREN.red]);
    expect(reds(0)).toBe(reds(2));
    expect(reds(0)).not.toBe(reds(3));
    expect(count(at(0, "day"), [SIREN.poolRed, SIREN.poolBlue])).toBe(0);
    const night = at(0, "night");
    expect(count(night, [SIREN.poolRed, SIREN.poolBlue])).toBeGreaterThan(100);
    // Sirens are not dimmed by the night tint.
    expect(count(night, [SIREN.red, SIREN.blue])).toBe(3 * 4);
  });
});
