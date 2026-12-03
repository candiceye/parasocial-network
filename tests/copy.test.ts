import { describe, expect, it } from "vitest";
import { alertForCaretaker, alertForGroup, groupDigest, alertForWard, nudgeText, revealText } from "../shared/copy";
import type { MeterAlert } from "../shared/health";

const ALERTS: MeterAlert[] = [{ meter: "fed", level: 1 }, { meter: "fed", level: 0 }, { meter: "clean", level: 1 }, { meter: "clean", level: 0 }];

describe("notification copy", () => {
  it("group version is a plain statement", () => {
    expect(ALERTS.map(a => alertForGroup(a, "Derek"))).toEqual(["Derek is hungry.", "Derek is starving.", "Derek is stinky.", "Derek pooped."]);
  });
  it("caretaker version says what to do, using pronouns when set", () => {
    expect(ALERTS.map(a => alertForCaretaker(a, "Derek", "he"))).toEqual([
      "Derek is hungry. Please feed him.", "Derek is starving. Please feed him.",
      "Derek is stinky. Please clean him up.", "Derek pooped. Please clean him up."]);
    expect(alertForCaretaker(ALERTS[0], "Ana", "she")).toBe("Ana is hungry. Please feed her.");
    expect(alertForCaretaker(ALERTS[0], "Jo", "they")).toBe("Jo is hungry. Please feed them.");
  });
  it("repeats the name when pronouns are skipped", () => {
    expect(alertForCaretaker(ALERTS[2], "Derek", null)).toBe("Derek is stinky. Please clean Derek up.");
    expect(alertForCaretaker(ALERTS[0], "Derek", null)).toBe("Derek is hungry. Please feed Derek.");
  });
  it("talks to someone who looks after themself", () => {
    expect(ALERTS.map(a => alertForCaretaker(a, "Derek", "he", true))).toEqual([
      "You're hungry. Please feed yourself.", "You're starving. Please feed yourself.",
      "You're stinky. Please clean yourself up.", "You pooped. Please clean yourself up."]);
    expect(ALERTS.map(alertForWard)).toEqual(["You're hungry.", "You're starving.", "You're stinky.", "You pooped."]);
  });
  it("never uses dashes", () => {
    const all = ALERTS.flatMap(a => [alertForGroup(a, "A"), alertForWard(a), alertForCaretaker(a, "A", null), alertForCaretaker(a, "A", "she", true)])
      .concat(revealText("A", false), nudgeText("A", false), nudgeText("A", true));
    for (const s of all) expect(s).not.toMatch(/[–—]/);
  });
  it("combines a morning of group alerts into one message", () => {
    const hungry = { meter: "fed" as const, level: 1 as const }, stinky = { meter: "clean" as const, level: 1 as const };
    expect(groupDigest([{ alert: hungry, name: "Derek" }])).toBe("Derek is hungry.");
    expect(groupDigest([{ alert: hungry, name: "Derek" }, { alert: stinky, name: "Derek" }])).toBe("Derek needs some care.");
    expect(groupDigest([{ alert: hungry, name: "Derek" }, { alert: stinky, name: "Ana" }])).toBe("Derek and Ana need some care.");
    expect(groupDigest(["A", "B", "C"].map(name => ({ alert: hungry, name })))).toBe("A, B and C need some care.");
    expect(groupDigest(["A", "B", "C", "D", "E"].map(name => ({ alert: hungry, name })))).toBe("A, B and 3 others need some care.");
  });
});
