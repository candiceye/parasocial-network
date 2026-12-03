import { describe, expect, it } from "vitest";
import {
  FULL_HEALTH, appearance, applyHabit, canThrowTomato, drain, drainAlerts, habitEffect, healthOf, isShiny,
  statusChip, suggestedMeter, throwTomato, undoHabit, UNDO_COST, type Health,
} from "../shared/health";

const h = (clean: number, fed: number, splatted = false): Health => ({ clean, fed, splatted });

describe("health meters", () => {
  it("starts full and shiny", () => {
    expect(FULL_HEALTH).toEqual(h(3, 3));
    expect(isShiny(FULL_HEALTH)).toBe(true);
  });

  it("drains each meter by one a day, never below zero, keeping the splat", () => {
    expect(drain(h(3, 3))).toEqual(h(2, 2));
    expect(drain(h(1, 0))).toEqual(h(0, 0));
    expect(drain(h(3, 3), 3)).toEqual(h(0, 0));
    expect(drain(h(2, 2, true))).toEqual(h(1, 1, true));
  });

  it("picks what a habit does", () => {
    expect(habitEffect(h(2, 1))).toEqual({ kind: "choose" });
    expect(habitEffect(h(0, 0))).toEqual({ kind: "choose" });
    expect(habitEffect(h(3, 1))).toEqual({ kind: "meter", meter: "fed" });
    expect(habitEffect(h(0, 3))).toEqual({ kind: "meter", meter: "clean" });
    expect(habitEffect(h(3, 3))).toEqual({ kind: "bux" });
  });

  it("suggests the lower meter, Clean on a tie", () => {
    expect(suggestedMeter(h(1, 2))).toBe("clean");
    expect(suggestedMeter(h(2, 1))).toBe("fed");
    expect(suggestedMeter(h(2, 2))).toBe("clean");
  });

  it("a habit raises exactly one meter by one", () => {
    expect(applyHabit(h(1, 1), "fed")).toEqual(h(1, 2));
    expect(applyHabit(h(1, 1), "clean")).toEqual(h(2, 1));
    expect(() => applyHabit(h(3, 1), "clean")).toThrow();
  });

  it("only a Clean habit washes off the splat", () => {
    expect(applyHabit(h(1, 1, true), "fed").splatted).toBe(true);
    expect(applyHabit(h(1, 1, true), "clean")).toEqual(h(2, 1));
  });

  it("a tomato costs Clean and splats, but not at Clean 0 or on a splat", () => {
    expect(throwTomato(h(3, 3))).toEqual(h(2, 3, true));
    expect(throwTomato(h(1, 0))).toEqual(h(0, 0, true));
    expect(canThrowTomato(h(0, 3))).toBe(false);
    expect(canThrowTomato(h(2, 2, true))).toBe(false);
    expect(() => throwTomato(h(0, 3))).toThrow();
  });

  it("a splatted character is never shiny", () => {
    expect(isShiny(throwTomato(FULL_HEALTH))).toBe(false);
    expect(appearance(h(3, 3, true)).shiny).toBe(false);
  });

  it("maps Fed to faces and Clean to dirt, and both full to shiny", () => {
    expect([3, 2, 1, 0].map(f => appearance(h(2, f)).face)).toEqual(["happy", "smile", "flat", "frown"]);
    expect([3, 2, 1, 0].map(c => appearance(h(c, 2)).dirt)).toEqual(["sparkle", "none", "stink", "poop"]);
    expect(appearance(h(3, 3))).toEqual({ face: "grin", dirt: "sparkle", shiny: true, splat: false });
    expect(appearance(h(3, 2)).shiny).toBe(false);
    expect(appearance(null)).toEqual({ face: "smile", dirt: "none", shiny: false, splat: false });
  });

  it("words the status, worst first", () => {
    expect(statusChip(h(3, 3)).text).toBe("Shiny");
    expect(statusChip(h(2, 2)).text).toBe("Fine");
    expect(statusChip(h(3, 2)).text).toBe("Fine");
    expect(statusChip(h(1, 3)).text).toBe("Stinky");
    expect(statusChip(h(0, 3)).text).toBe("Pooped");
    expect(statusChip(h(3, 1)).text).toBe("Hungry");
    expect(statusChip(h(3, 0)).text).toBe("Starving");
    expect(statusChip(h(0, 0)).text).toBe("Pooped");           // Clean wins a tie
    expect(statusChip(h(1, 1)).text).toBe("Stinky");
    expect(statusChip(h(2, 0)).text).toBe("Starving");         // the lower meter is the worse problem
    expect(statusChip(h(1, 0)).text).toBe("Starving");
    expect(statusChip(h(0, 1)).text).toBe("Pooped");
    expect(statusChip(h(2, 2, true)).text).toBe("Tomatoed");
    expect(statusChip(h(0, 0, true)).text).toBe("Tomatoed");
  });

  it("keeps chip colors sensible", () => {
    expect(["Shiny", "Fine"].map(t => [h(3, 3), h(2, 2)].map(statusChip).find(c => c.text === t)!.cls)).toEqual(["ok", "ok"]);
    expect(statusChip(h(1, 3)).cls).toBe("meh");
    expect(statusChip(h(3, 1)).cls).toBe("meh");
    expect(statusChip(h(0, 3)).cls).toBe("bad");
    expect(statusChip(h(3, 0)).cls).toBe("bad");
  });

  it("reports drains that reach 1 or 0, once per meter", () => {
    expect(drainAlerts(h(3, 3), drain(h(3, 3)))).toEqual([]);
    expect(drainAlerts(h(2, 2), drain(h(2, 2)))).toEqual([{ meter: "clean", level: 1 }, { meter: "fed", level: 1 }]);
    expect(drainAlerts(h(1, 3), drain(h(1, 3)))).toEqual([{ meter: "clean", level: 0 }]);
    expect(drainAlerts(h(0, 1), drain(h(0, 1)))).toEqual([{ meter: "fed", level: 0 }]);   // Clean stayed at 0: no repeat
    expect(drainAlerts(h(0, 0), drain(h(0, 0)))).toEqual([]);
  });

  it("reads health from a town row", () => {
    expect(healthOf({ in_ring: true, clean: 2, fed: 1, tomatoed: true })).toEqual(h(2, 1, true));
    expect(healthOf({ in_ring: false, clean: null, fed: null, tomatoed: false })).toBeNull();
  });

  it("undo takes the meter point back, never below zero, and never touches the splat", () => {
    expect(UNDO_COST).toBe(1);
    expect(undoHabit(h(2, 3), "fed")).toEqual(h(2, 2));
    expect(undoHabit(h(2, 3), "clean")).toEqual(h(1, 3));
    expect(undoHabit(h(0, 0), "clean")).toEqual(h(0, 0));
    expect(undoHabit(h(3, 3), null)).toEqual(h(3, 3));                      // a BUX log has no meter to take back
    expect(undoHabit(h(2, 1, true), "clean")).toEqual(h(1, 1, true));       // the splat stays as it is
    expect(undoHabit(h(2, 1), "clean").splatted).toBe(false);               // and an undo never makes one
    expect(isShiny(undoHabit(FULL_HEALTH, "fed"))).toBe(false);
    for (const c of [0, 1, 2, 3]) for (const f of [0, 1, 2, 3]) for (const splat of [false, true]) {
      if (splat && c === 3) continue;
      for (const meter of ["clean", "fed"] as const) { const u = undoHabit(h(c, f, splat), meter); expect(!u.splatted || u.clean < 3).toBe(true); }
    }
  });

  it("plays a whole week", () => {
    // Mon full. Tue 3am drain. A feed, a clean, then the weekend drains.
    let s = FULL_HEALTH;
    s = drain(s);                                 // Tue: 2/2
    s = throwTomato(s);                           // splat: 1/2
    s = applyHabit(s, "fed");                     // 1/3, still splatted
    expect(s).toEqual(h(1, 3, true));
    s = applyHabit(s, "clean");                   // 2/3, splat gone
    expect(s).toEqual(h(2, 3));
    s = drain(drain(s));                          // Thu, Fri
    expect(s).toEqual(h(0, 1));
  });
});
