import { describe, expect, it } from "vitest";
import { makeRing, isSingleCycle, cyclePairs } from "../shared/ring";

function seeded(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe("weekly ring", () => {
  it("one person looks after themself", () => {
    expect(makeRing(["a"])).toEqual([{ caretaker: "a", ward: "a" }]);
  });
  it("two people look after each other", () => {
    const r = makeRing(["a", "b"]);
    expect(new Set(r.map(p => `${p.caretaker}>${p.ward}`))).toEqual(new Set(["a>b", "b>a"]));
  });
  it("always forms one single cycle, nobody self-assigned when n > 1", () => {
    for (let n = 2; n <= 12; n++) for (let s = 1; s <= 30; s++) {
      const r = makeRing(ids(n), [], seeded(s * 31 + n));
      expect(isSingleCycle(ids(n), r)).toBe(true);
      expect(r.every(p => p.caretaker !== p.ward)).toBe(true);
    }
  });
  it("avoids last week's pairs when possible", () => {
    for (let n = 3; n <= 12; n++) for (let s = 1; s <= 20; s++) {
      const last = cyclePairs(ids(n));
      const r = makeRing(ids(n), last, seeded(s + n * 100));
      const old = new Set(last.map(p => `${p.caretaker}>${p.ward}`));
      expect(r.filter(p => old.has(`${p.caretaker}>${p.ward}`)).length).toBe(0);
    }
  });
  it("for 3 people, picks the reverse loop of last week", () => {
    const r = makeRing(["a", "b", "c"], cyclePairs(["a", "b", "c"]), seeded(7));
    expect(new Set(r.map(p => `${p.caretaker}>${p.ward}`))).toEqual(new Set(["a>c", "c>b", "b>a"]));
  });
  it("rejects broken rings", () => {
    expect(isSingleCycle(["a", "b", "c", "d"], [
      { caretaker: "a", ward: "b" }, { caretaker: "b", ward: "a" },
      { caretaker: "c", ward: "d" }, { caretaker: "d", ward: "c" },
    ])).toBe(false);
  });
});


describe("single-cycle validation and rollover", () => {
  it("stays one cycle through every weekly shuffle for 1 to 12 people", () => {
    for (let n = 1; n <= 12; n++) {
      let last = cyclePairs(ids(n));
      for (let week = 0; week < 15; week++) {
        const ring = makeRing(ids(n), last, seeded(n * 100 + week));
        expect(isSingleCycle(ids(n), ring)).toBe(true);
        if (n > 2) expect(ring.some(p => ring.some(q => p.caretaker === q.ward && p.ward === q.caretaker))).toBe(false);
        last = ring;
      }
    }
  });
  it("rejects foreign people, duplicates, self loops and disconnected pairs", () => {
    expect(isSingleCycle(ids(5), [...cyclePairs(ids(1)), ...cyclePairs(ids(5).slice(1,3)), ...cyclePairs(ids(5).slice(3))])).toBe(false);
    expect(isSingleCycle(["a", "b"], cyclePairs(["a", "outside"]))).toBe(false);
    expect(isSingleCycle(["a", "a"], cyclePairs(["a", "a"]))).toBe(false);
    expect(isSingleCycle([], [])).toBe(true);
  });
  it("avoids pairings from earlier weeks while fresh ones exist", () => {
    const people = ids(12);
    const history: { caretaker: string; ward: string }[][] = [];
    for (let week = 0; week < 5; week++) {
      const r = makeRing(people, history[history.length - 1] ?? [], seeded(week + 7), 2000, history.flat());
      expect(isSingleCycle(people, r)).toBe(true);
      const before = new Set(history.flat().map(p => `${p.caretaker}>${p.ward}`));
      expect(r.filter(p => before.has(`${p.caretaker}>${p.ward}`))).toEqual([]);
      history.push(r);
    }
  });
});
