import { describe, expect, it } from "vitest";
import { billboardGrid, billboardLines, WALL_SIGN_OWNER } from "../src/pixel/billboard";
import { textWidth } from "../src/pixel/font";
import { drawTown, type TownMember } from "../src/pixel/town";
import { MARKER_ITEM, welcomeMessage } from "../src/pixel/sign-item";
import { DEFAULT_LOOK } from "../src/pixel/character";

describe("billboard", () => {
  it("keeps full maximum-length town names in the default and validates the shop sprite", () => {
    const welcome = welcomeMessage("W".repeat(40));
    expect(welcome).toBe("Welcome to " + "W".repeat(40));
    expect([...welcome].length).toBeLessThanOrEqual(60);
    expect(billboardLines(welcome).join("").replace(/\s/g, "")).toBe(welcome.replace(/\s/g, ""));
    expect(MARKER_ITEM.cells.every(row => row.length === MARKER_ITEM.w)).toBe(true);
  });
  it("wraps full messages and long words without truncation", () => {
    for (const message of ["W".repeat(60), "ABCDEFGHIJKLMNO ".repeat(3).trim(), "DRINK WATER CALL YOUR MOM", "HELLO ".repeat(10).trim()]) {
      const lines = billboardLines(message);
      expect(lines.every(line => textWidth(line) <= 72)).toBe(true);
      expect(lines.join("").replace(/\s/g, "")).toBe(message.replace(/\s/g, ""));
      expect(billboardGrid(message).h).toBeLessThanOrEqual(122);
    }
  });
  it("has no sign or sign hit area on the original small block", () => {
    for (let n = 0; n <= 4; n++) {
      const members: TownMember[] = Array.from({ length: n }, (_, slot) => ({ id: String(slot), slot, look: DEFAULT_LOOK, status: "in", health: { clean: 3, fed: 3, splatted: false } }));
      const scene = drawTown(members, 20, "day", "WELCOME TO DEERFIELD");
      expect(scene.sign).toBeNull();
      expect(scene.grid.cells).toEqual(drawTown(members, 20, "day", null).grid.cells);
    }
  });
  it.each(["WELCOME TO DEERFIELD", "W".repeat(60)])("stands on the park grass, off the fountain plaza, without covering people: %s", message => {
    for (let n = 5; n <= 12; n++) for (const phase of ["day", "night"] as const) {
      const members: TownMember[] = Array.from({ length: n }, (_, slot) => ({ id: String(slot), slot, look: DEFAULT_LOOK, status: "in", health: { clean: 3, fed: 3, splatted: false } }));
      const original = drawTown(members, 20, phase, null);
      const signed = drawTown(members, 20, phase, message);
      const sign = signed.sign!;
      expect(sign).toBeTruthy();
      let signPixels = 0, coveredCharacters = 0;
      for (let y = 0; y < signed.grid.h; y++) for (let x = 0; x < signed.grid.w; x++) {
        if (signed.grid.own?.[y][x] !== WALL_SIGN_OWNER) continue;
        signPixels++;
        if (original.grid.lay?.[y][x] === "c") coveredCharacters++;
      }
      expect(signPixels).toBeGreaterThan(0);
      expect(coveredCharacters).toBe(0);
      // Full text is still preserved by the close-up wrapping, never truncated.
      expect(billboardLines(message).join("").replace(/\s/g, "")).toBe(message.replace(/\s/g, ""));
    }
  });
});
