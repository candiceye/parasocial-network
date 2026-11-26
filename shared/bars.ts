/* Health bars and dollars, computed only from how many habits the caretaker
   logged on each game day of the assignment. Mirrors SQL pn_sim().

   counts[i]  habits the caretaker logged on day i of the assignment
   completed  how many of those days have ended (end-of-day rule applied)

   For each day: every habit clears one bar (newest first); a habit logged
   while the ward has 0 bars earns $1. When a day ends with zero habits,
   add one bar (max 3). Bars start at 0 each week. */
export const MAX_BARS = 3;

export interface BarState { bars: number; dollars: number }

export function simulate(counts: number[], completed: number): BarState {
  let bars = 0, dollars = 0;
  counts.forEach((k, i) => {
    const cleared = Math.min(bars, k);
    bars -= cleared;
    dollars += k - cleared;
    if (i < completed && k === 0) bars = Math.min(MAX_BARS, bars + 1);
  });
  return { bars, dollars };
}

/** Did a bar get added when day `endedIndex` ended? Returns the new level or 0. */
export function barAddedAt(counts: number[], endedIndex: number): number {
  if (endedIndex < 0 || endedIndex >= counts.length || counts[endedIndex] !== 0) return 0;
  const before = simulate(counts.slice(0, endedIndex + 1), endedIndex).bars;
  return before < MAX_BARS ? before + 1 : 0;
}

export type Mood = "fresh" | "stinky" | "hungry" | "pooped";
export const moodFor = (bars: number): Mood =>
  bars <= 0 ? "fresh" : bars === 1 ? "stinky" : bars === 2 ? "hungry" : "pooped";
export const MOOD_LABEL: Record<Mood, string> = { fresh: "Fresh", stinky: "Stinky", hungry: "Hungry", pooped: "Pooped" };
