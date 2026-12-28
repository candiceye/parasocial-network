import { describe, expect, it } from "vitest";
import { carPose, carCycle, CAR_GAP, drawCar, drawTown, layout, type TownMember } from "../src/pixel/town";
import { CAR_LIGHT, EMISSIVE, applyPhase } from "../src/pixel/phase";
import { drawShelter } from "../src/pixel/bus-stop";
import { blank, palette } from "../src/pixel/grid";
import { mix } from "../src/pixel/color";
import type { Look } from "../src/pixel/character";

const look = { hair: "Long", hat: "None", hairColor: "#4d4066", skin: "#f5d5c0", outfit: "Hoodie", top: "#f3a08f", bag: true } as Look;
const town = (homes: number): TownMember[] => Array.from({ length: homes }, (_, k) => ({
  id: `m${k}`, slot: k, status: k === homes - 1 && homes > 2 ? "bus" : "in",
  health: { clean: k % 4, fed: (k + 1) % 4, splatted: false }, look,
}));

describe("one-way car loop", () => {
  it("lets headlights cross the grass edge without drawing the car in the ground pass", () => {
    const g = blank(220, 220);
    drawCar(g, 110, 20, { a: 30, b: 30, heading: "-i", lift: 0, brake: false, visible: true }, true,
      { aLo: 24, aHi: 100, bLo: 24, bHi: 100 }, "light");
    let grassLight = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (!g.cells[y][x]) continue;
      const a = ((x + .5 - 110) / 2 + y + .5 - 20) / 2;
      if (a < 24) grassLight++;
    }
    expect(grassLight).toBeGreaterThan(0);
    expect([...palette(g)].every(c => [CAR_LIGHT.pool, CAR_LIGHT.poolCore, CAR_LIGHT.tailGlow].includes(c))).toBe(true);
  });
  for (let homes = 1; homes <= 12; homes++) {
    const members = town(homes), L = layout(members), { N, W, H, OX, OY } = L;
    const cycle = carCycle(N), leg = (cycle - CAR_GAP) / 2;
    it(`${homes} homes: enters right, turns once, exits left, then waits offscreen`, () => {
      let hidden = 0;
      for (let f = 0; f < cycle; f++) {
        const p = carPose(f, N), next = carPose(f + 1, N);
        expect(Number.isInteger(p.a) && Number.isInteger(p.b)).toBe(true);
        expect(p.heading).toBe(f < leg ? "-i" : "+j");
        expect(f < leg ? p.b : p.a).toBe(30);
        if (!p.visible) hidden++;
        if (f < cycle - 1) {
          expect(next.a).toBeLessThanOrEqual(p.a);
          expect(next.b).toBeGreaterThanOrEqual(p.b);
          expect(Math.abs(next.a - p.a) + Math.abs(next.b - p.b)).toBeLessThanOrEqual(1);
        }
      }
      expect(hidden).toBe(CAR_GAP);
      expect(carPose(cycle, N)).toEqual(carPose(0, N));
      // The car and its light are hidden past the land edge before either reset, in both directions.
      for (const f of [0, 2 * leg - 1, 2 * leg, cycle - 1]) {
        const g = blank(W, H);
        drawCar(g, OX, OY, carPose(f, N), true, { aLo: 24, aHi: N * 12, bLo: 24, bHi: N * 12 });
        expect(palette(g).size).toBe(0);
      }
    });
    for (const phase of ["day", "night"] as const) it(`${homes} homes, ${phase}: valid opaque palette cells across entry, turn, exit and gap`, () => {
      for (const f of [0, 44, leg - 1, leg, leg + 12, 2 * leg - 44, 2 * leg, cycle - 1]) {
        const t = drawTown(members, f, phase);
        expect([...palette(t.grid)].every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
        expect(Object.keys(t.anchors)).toHaveLength(homes);
      }
    });
  }
  it("keeps visible shelter roofs above passing cars in every town size", () => {
    const sizes = new Set<number>();
    let overlaps = 0;
    for (let homes = 1; homes <= 12; homes++) {
      const members = town(homes).map(m => ({ ...m, status: "in" as const }));
      const { N, OX, OY } = layout(members);
      if (sizes.has(N)) continue;
      sizes.add(N);
      const busI = N - 2, busJ = 3;
      const x0 = OX + (busI - busJ) * 24 - 32;
      const y0 = OY + (busI + busJ + 1) * 12 - 40;
      const shelter = blank(80, 60);
      drawShelter(shelter, OX - x0, OY - y0, busI * 12 - 2, busJ * 12 + 1);
      const roofColors = new Set(["#f3a08f", "#e3897a", "#ffc2b3"]);
      const roof: [number, number][] = [];
      for (let y = 0; y < shelter.h; y++) for (let x = 0; x < shelter.w; x++)
        if (roofColors.has(shelter.cells[y][x] || "")) roof.push([x, y]);
      const visibleRoof = (["day", "night"] as const).map(phase => {
        const baseline = drawTown(members, carCycle(N) - 1, phase);
        const expected = applyPhase({ ...shelter, cells: shelter.cells.map(row => [...row]) }, phase);
        // A foreground tree may legitimately cover some roof cells; only the
        // roof still visible without a car must remain visible as it passes.
        const cells = roof.filter(([x, y]) => baseline.grid.cells[y0 + y][x0 + x] === expected.cells[y][x]);
        expect(cells.length).toBeGreaterThan(100);
        return { phase, cells, expected };
      });
      for (let frame = 0; frame < carCycle(N); frame++) {
        const car = blank(80, 60);
        drawCar(car, OX - x0, OY - y0, carPose(frame, N), false,
          { aLo: 24, aHi: N * 12, bLo: 24, bHi: N * 12 }, "body");
        if (!roof.some(([x, y]) => car.cells[y][x])) continue;
        overlaps++;
        // Cover every overlap on the smallest block. Larger blocks translate
        // the same shelter/road geometry; sample their overlap frames to also
        // cover differing foreground scenery without a minute-long render test.
        if (homes > 4 && frame % 8 !== 0) continue;
        for (const { phase, cells, expected } of visibleRoof) {
          const scene = drawTown(members, frame, phase);
          for (const [x, y] of cells) expect(scene.grid.cells[y0 + y][x0 + x]).toBe(expected.cells[y][x]);
        }
      }
    }
    expect(sizes.size).toBe(9);
    expect(overlaps).toBeGreaterThan(100);
  }, 40_000);
  it("keeps the approved front/rear lights and all emissive colors through tinting", () => {
    for (const heading of ["-i", "+j"] as const) {
      const g = blank(220, 220);
      drawCar(g, 110, 20, { a: 40, b: 40, heading, lift: 0, brake: false, visible: true }, true,
        { aLo: 24, aHi: 100, bLo: 24, bHi: 100 });
      const colors = palette(applyPhase(g, "night"));
      expect(colors.has(heading === "-i" ? CAR_LIGHT.tail : CAR_LIGHT.head)).toBe(true);
      expect(colors.has(heading === "-i" ? CAR_LIGHT.head : CAR_LIGHT.tail)).toBe(false);
    }
    for (const hex of ["#ffe9a3", "#fff3c4", "#fffbe6", "#ffd98a", "#d9b868", "#d8d8ee", "#e9e3c6", ...Object.values(CAR_LIGHT)]) {
      expect(EMISSIVE.has(hex)).toBe(true);
      expect(applyPhase(blank(1, 1, hex), "night").cells[0][0]).toBe(hex);
    }
  });
  it("blends the car's lamps into the town's ground instead of covering it", () => {
    const members = town(6).map(m => ({ ...m, status: "in" as const })), { N } = layout(members);
    const leg = (carCycle(N) - CAR_GAP) / 2;
    // Mid-way down the top street, clear of the billboard and the bus shelter.
    const lit = drawTown(members, leg - 40, "night").grid, dark = drawTown(members, carCycle(N) - 1, "night").grid;
    // The flat pool colors are only for a car drawn on its own.
    for (const flat of [CAR_LIGHT.pool, CAR_LIGHT.poolCore, CAR_LIGHT.tailGlow]) expect(palette(lit).has(flat)).toBe(false);
    // Every lit cell is its own ground color moved toward the lamp, so lane dashes and
    // sidewalk under the light stay visible instead of becoming one flat patch.
    const blends = (ground: string) => [mix(ground, CAR_LIGHT.head, 0.33), mix(ground, CAR_LIGHT.head, 0.57), mix(ground, CAR_LIGHT.tail, 0.3)];
    const grounds = new Set<string>();
    let cells = 0;
    for (let y = 0; y < lit.h; y++) for (let x = 0; x < lit.w; x++) {
      const ground = dark.cells[y][x], now = lit.cells[y][x];
      if (!ground || !now || ground === now || !blends(ground).includes(now)) continue;
      cells++; grounds.add(ground);
    }
    expect(cells).toBeGreaterThan(100);
    expect(grounds.size).toBeGreaterThan(1);
  });
});
