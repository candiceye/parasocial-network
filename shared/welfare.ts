/* Welfare dogs: three dogs sit outside the home of a caretaker who can afford to help their
   ward but has left them stinky or hungry for a full day. Pure types and words only. */

/** One caretaker being visited. BUX, Food and Soap are private everywhere else in the app. */
export interface WelfareVisit {
  caretaker_id: string; ward_id: string;
  /** The ward has been stinky (Clean 1 or less) for a full day, and the caretaker has Soap or the BUX for it. */
  stinky: boolean;
  /** The same for hungry (Fed 1 or less) and Food. */
  hungry: boolean;
  /** When the ward first dropped that low. */
  since: string;
  bux: number; food: number; soap: number;
}

/** "stinky", "hungry" or both. `join` is "and" in a statement and "or" after "no longer". */
export function welfareState(v: Pick<WelfareVisit, "stinky" | "hungry">, join: "and" | "or" = "and"): string {
  return v.stinky && v.hungry ? `stinky ${join} hungry` : v.hungry ? "hungry" : "stinky";
}

/** Whole days the ward has been left like this: "1 day", "2 days". Never less than a day. */
export function welfareDays(since: string, now = Date.now()): string {
  const days = Math.max(1, Math.floor((now - Date.parse(since)) / 86_400_000));
  return `${days} day${days === 1 ? "" : "s"}`;
}
