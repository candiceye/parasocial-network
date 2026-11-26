/* Notification copy. Plain statements, never in a character's voice.
   Uses the ward's pronouns when set, otherwise repeats their name. */
export type Pronouns = "he" | "she" | "they" | null;

export const PRONOUN_OPTIONS: { value: Exclude<Pronouns, null>; label: string }[] = [
  { value: "he", label: "he/him/his" },
  { value: "she", label: "she/her/hers" },
  { value: "they", label: "they/them/theirs" },
];

export function objectRef(name: string, pronouns: Pronouns): string {
  return pronouns === "he" ? "him" : pronouns === "she" ? "her" : pronouns === "they" ? "them" : name;
}

export function barForGroup(level: number, name: string): string {
  return level >= 3 ? `${name} pooped.` : level === 2 ? `${name} is hungry.` : `${name} is stinky.`;
}

export function barForWard(level: number): string {
  return level >= 3 ? "You pooped." : level === 2 ? "You're hungry." : "You're stinky.";
}

export function barForCaretaker(level: number, name: string, pronouns: Pronouns, self = false): string {
  if (self) {
    return level >= 3 ? "You pooped. Please clean up after yourself."
      : level === 2 ? "You're hungry. Please feed yourself." : "You're stinky. Please clean yourself up.";
  }
  const o = objectRef(name, pronouns);
  return level >= 3 ? `${name} pooped. Please clean up after ${o}.`
    : level === 2 ? `${name} is hungry. Please feed ${o}.` : `${name} is stinky. Please clean ${o} up.`;
}

export function nudgeText(wardName: string, self: boolean): string {
  return self ? "You haven't logged a habit today. Any one counts." : `You haven't logged a habit today. Any one keeps ${wardName} fresh.`;
}
export const REVIEW_TEXT = "Review your habits for next week.";
export function revealText(wardName: string, self: boolean): string {
  return self ? "New week! You're looking after yourself." : `New week! You're looking after ${wardName}.`;
}
