import { describe, expect, it } from "vitest";
import { simulate, barAddedAt, moodFor } from "../shared/bars";

describe("health bars", () => {
  it("starts the week at 0 bars", () => {
    expect(simulate([0], 0)).toEqual({ bars: 0, dollars: 0 });
  });
  it("adds a bar only when a day ENDS with zero habits", () => {
    expect(simulate([0], 0).bars).toBe(0);          // today, not over yet
    expect(simulate([0, 0], 1).bars).toBe(1);       // yesterday was a zero
  });
  it("any one habit that day prevents the new bar", () => {
    expect(simulate([1, 0], 1).bars).toBe(0);
  });
  it("caps at 3 bars", () => {
    expect(simulate([0, 0, 0, 0, 0, 0], 5).bars).toBe(3);
  });
  it("each habit clears one bar, extras earn $1", () => {
    // three zero days -> 3 bars, then 2 habits -> 1 bar, no dollars
    expect(simulate([0, 0, 0, 2], 3)).toEqual({ bars: 1, dollars: 0 });
    // 3 bars then 5 habits -> 0 bars, $2
    expect(simulate([0, 0, 0, 5], 3)).toEqual({ bars: 0, dollars: 2 });
  });
  it("a habit at 0 bars earns $1", () => {
    expect(simulate([1, 1, 3], 2)).toEqual({ bars: 0, dollars: 5 });
  });
  it("a clearing day still counts as a habit day (no new bar)", () => {
    // day0 zero -> 1 bar; day1 one habit clears it and blocks a new bar
    expect(simulate([0, 1, 0], 2)).toEqual({ bars: 0, dollars: 0 });
  });
  it("undo reverses effects (state is a pure function of counts)", () => {
    const before = simulate([0, 0], 1);
    const logged = simulate([0, 1], 1);
    const undone = simulate([0, 0], 1);
    expect(logged).toEqual({ bars: 0, dollars: 0 });
    expect(undone).toEqual(before);
  });
  it("reports when a bar was added at a day boundary", () => {
    expect(barAddedAt([0, 0], 0)).toBe(1);
    expect(barAddedAt([0, 0, 0], 1)).toBe(2);
    expect(barAddedAt([1, 0], 0)).toBe(0);
    expect(barAddedAt([0, 0, 0, 0], 2)).toBe(3);
    expect(barAddedAt([0, 0, 0, 0, 0], 3)).toBe(0); // already at max
  });
  it("names moods", () => {
    expect([0, 1, 2, 3].map(moodFor)).toEqual(["fresh", "stinky", "hungry", "pooped"]);
  });
});
