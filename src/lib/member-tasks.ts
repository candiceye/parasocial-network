import type { Member, TownData } from "./api";

/** A resident's care tasks belong to their caretaker, not to that resident. */
export function memberTasks(town: TownData, resident: Member) {
  const caretaker = resident.in_ring && resident.caretaker_id
    ? town.members.find(m => m.id === resident.caretaker_id) ?? null : null;
  const viewer = town.members.find(m => m.id === town.me?.id);
  const isYourWard = caretaker?.id === town.me?.id && viewer?.ward_id === resident.id;
  return { caretaker, isYourWard: Boolean(isYourWard), label: caretaker
    ? caretaker.id === town.me?.id ? "Your tasks" : `${caretaker.name}'s tasks`
    : "No caretaker assigned yet" };
}
