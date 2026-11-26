import { describe, expect, it } from "vitest";
import { addDays, gameDay, isoDow, weekEnd, weekStart, phaseForHour, daysBetween } from "../shared/time";

// Helper: an instant given as a Pacific wall-clock time with an explicit offset.
const at = (iso: string) => new Date(iso);

describe("game day (3am America/Los_Angeles)", () => {
  it("2:59am Pacific still belongs to the previous day", () => {
    expect(gameDay(at("2026-11-25T02:59:00-08:00"))).toBe("2026-11-24");
  });
  it("3:00am Pacific starts the new day", () => {
    expect(gameDay(at("2026-11-25T03:00:00-08:00"))).toBe("2026-11-25");
  });
  it("late evening is the same day", () => {
    expect(gameDay(at("2026-11-25T23:30:00-08:00"))).toBe("2026-11-25");
  });
  it("uses Pacific time, not UTC (10:30 UTC = 2:30am Pacific)", () => {
    expect(gameDay(at("2026-11-25T10:30:00Z"))).toBe("2026-11-24");
    expect(gameDay(at("2026-11-25T11:00:00Z"))).toBe("2026-11-25");
  });
  it("handles daylight time (PDT, UTC-7)", () => {
    expect(gameDay(at("2026-07-01T02:59:00-07:00"))).toBe("2026-06-30");
    expect(gameDay(at("2026-07-01T03:00:00-07:00"))).toBe("2026-07-01");
  });
  it("handles the spring-forward night (wall clock minus 3 hours)", () => {
    // 2026-03-08: clocks jump 2:00 -> 3:00 PDT. 3:30am PDT is the new day.
    expect(gameDay(at("2026-03-08T03:30:00-07:00"))).toBe("2026-03-08");
    expect(gameDay(at("2026-03-08T01:30:00-08:00"))).toBe("2026-03-07");
  });
  it("handles the fall-back night", () => {
    // 2026-11-01: 1:00-2:00 happens twice; both are still Oct 31's game day.
    expect(gameDay(at("2026-11-01T01:30:00-07:00"))).toBe("2026-10-31");
    expect(gameDay(at("2026-11-01T01:30:00-08:00"))).toBe("2026-10-31");
    expect(gameDay(at("2026-11-01T03:00:00-08:00"))).toBe("2026-11-01");
  });
});

describe("weeks (Monday to Sunday)", () => {
  it("knows weekdays", () => {
    expect(isoDow("2026-11-23")).toBe(1); // Monday
    expect(isoDow("2026-11-29")).toBe(7); // Sunday
  });
  it("finds the Monday and Sunday of a week", () => {
    expect(weekStart("2026-11-25")).toBe("2026-11-23");
    expect(weekStart("2026-11-23")).toBe("2026-11-23");
    expect(weekStart("2026-11-29")).toBe("2026-11-23");
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekEnd("2026-11-25")).toBe("2026-11-29");
  });
  it("Sunday 2:30am Monday-morning wall clock is still Sunday's game day, so still last week", () => {
    const d = gameDay(at("2026-11-30T02:30:00-08:00"));
    expect(d).toBe("2026-11-29");
    expect(weekStart(d)).toBe("2026-11-23");
    expect(weekStart(gameDay(at("2026-11-30T03:00:00-08:00")))).toBe("2026-11-30");
  });
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(daysBetween("2026-12-28", "2027-01-03")).toBe(6);
  });
});

describe("time of day", () => {
  it("maps hours to phases", () => {
    expect([4, 5, 7, 8, 14, 15, 18, 19, 23].map(phaseForHour)).toEqual(
      ["night", "sunrise", "sunrise", "day", "day", "afternoon", "afternoon", "night", "night"]);
  });
});
