import { describe, expect, it } from "vitest";
import { barForCaretaker, barForGroup, revealText } from "../shared/copy";

describe("notification copy", () => {
  it("uses pronouns when set", () => {
    expect(barForCaretaker(1, "Derek", "he")).toBe("Derek is stinky. Please clean him up.");
    expect(barForCaretaker(2, "Ana", "she")).toBe("Ana is hungry. Please feed her.");
    expect(barForCaretaker(2, "Jo", "they")).toBe("Jo is hungry. Please feed them.");
  });
  it("repeats the name when pronouns are skipped", () => {
    expect(barForCaretaker(1, "Derek", null)).toBe("Derek is stinky. Please clean Derek up.");
  });
  it("group version is a plain statement", () => {
    expect([1, 2, 3].map(l => barForGroup(l, "Derek"))).toEqual(["Derek is stinky.", "Derek is hungry.", "Derek pooped."]);
  });
  it("never uses dashes", () => {
    const all = [1, 2, 3].flatMap(l => [barForGroup(l, "A"), barForCaretaker(l, "A", null), barForCaretaker(l, "A", "she", true)]).concat(revealText("A", false));
    for (const s of all) expect(s).not.toMatch(/[–—]/);
  });
});
