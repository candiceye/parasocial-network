import { character, type Look, type CharMood } from "./character.js";
import { blank, stamp } from "./grid.js";
import { FLY_A, FLY_B, STINK } from "./props.js";

export function moodFromBars(bars: number): CharMood {
  return bars <= 0 ? "fresh" : bars === 1 ? "stinky" : bars === 2 ? "hungry" : "pooped";
}

type Status = { bars?: number; tomatoed?: boolean };

export function headGrid(look: Look, status: Status = {}, bg: string | null = "#efe6d4", frame = 0) {
  const mood = moodFromBars(status.bars ?? 0);
  const grid = blank(24, 20, bg);
  stamp(grid, character(look, { mood, tomatoed: status.tomatoed, frame }), 2, 3);   // 20 wide in a 24 wide grid: centered
  if (mood !== "fresh") {
    stamp(grid, STINK[frame % 2], 0, 8 - frame % 3);
    stamp(grid, STINK[(frame + 1) % 2], 22, 10 - frame % 3);
    stamp(grid, frame % 2 ? FLY_A : FLY_B, 2 + frame % 4, 2);
    stamp(grid, frame % 2 ? FLY_B : FLY_A, 19 - frame % 3, 4);
  }
  return grid;
}
