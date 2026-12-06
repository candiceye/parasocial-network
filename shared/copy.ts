import type { MeterAlert } from "./health.js";

/* Notification copy. Plain statements, never in a character's voice.
   Uses the ward's pronouns when set, otherwise repeats their name. */
export type Pronouns = "he" | "she" | "they" | null;

export const PRONOUN_OPTIONS: { value: Exclude<Pronouns, null>; label: string }[] = [
  { value: "he", label: "he/him" },
  { value: "she", label: "she/her" },
  { value: "they", label: "they/them" },
];

export function objectRef(name: string, pronouns: Pronouns): string {
  return pronouns === "he" ? "him" : pronouns === "she" ? "her" : pronouns === "they" ? "them" : name;
}

/** "Derek is hungry." Plain statements for the whole group. */
export function alertForGroup(a: MeterAlert, name: string): string {
  return a.meter === "fed" ? `${name} is ${a.level === 0 ? "starving" : "hungry"}.` : a.level === 0 ? `${name} pooped.` : `${name} is stinky.`;
}

/** One message for the rest of the town when several friends had alerts this morning.
    A single alert reads exactly like alertForGroup. */
export function groupDigest(items: { alert: MeterAlert; name: string }[]): string {
  if (items.length === 1) return alertForGroup(items[0].alert, items[0].name);
  const names = [...new Set(items.map(i => i.name))];
  if (names.length === 1) return `${names[0]} needs some care.`;
  const list = names.length <= 3 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : `${names.slice(0, 2).join(", ")} and ${names.length - 2} others`;
  return `${list} need some care.`;
}

/** The ward's own version. */
export function alertForWard(a: MeterAlert): string {
  return a.meter === "fed" ? `You're ${a.level === 0 ? "starving" : "hungry"}.` : a.level === 0 ? "You pooped." : "You're stinky.";
}

/** The caretaker's version says what to do about it. */
export function alertForCaretaker(a: MeterAlert, name: string, pronouns: Pronouns, self = false): string {
  if (self) return `${alertForWard(a)} Please ${a.meter === "fed" ? "feed" : "clean"} yourself${a.meter === "fed" ? "" : " up"}.`;
  const o = objectRef(name, pronouns);
  return `${alertForGroup(a, name)} Please ${a.meter === "fed" ? `feed ${o}` : `clean ${o} up`}.`;
}

export function nudgeText(wardName: string, self: boolean): string {
  return self ? "You haven't logged a habit today. Any one counts." : `You haven't logged a habit today. Any one helps ${wardName}.`;
}
export const REVIEW_TEXT = "Review your habits for next week.";
export const BOARD_TEXT = "This week's caretaker ranking is in.";
export function revealText(wardName: string, self: boolean): string {
  return self ? "New week! You're looking after yourself." : `New week! You're looking after ${wardName}.`;
}
