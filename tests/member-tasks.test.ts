import { describe, expect, it } from "vitest";
import { memberTasks } from "../src/lib/member-tasks";
import type { Member, TownData } from "../src/lib/api";

const resident = (id: string, name: string, caretaker_id: string, ward_id: string) => ({
  id, name, caretaker_id, ward_id, in_ring: true, days: [],
} as unknown as Member);
const candi = resident("c", "Candi", "p", "a");
const ana = resident("a", "Ana", "c", "p");
const paul = resident("p", "Paul", "a", "c");
const town = { me: { id: "c" }, members: [candi, ana, paul] } as TownData;

describe("tasks shown on a resident card", () => {
  it("shows my tasks and allows editing on my ward's card", () => {
    expect(memberTasks(town, ana)).toEqual({ caretaker: candi, isYourWard: true, label: "Your tasks" });
  });
  it("shows my caretaker's tasks read-only on my own card", () => {
    expect(memberTasks(town, candi)).toEqual({ caretaker: paul, isYourWard: false, label: "Paul's tasks" });
  });
  it("shows another resident's caretaker's tasks read-only", () => {
    expect(memberTasks(town, paul)).toEqual({ caretaker: ana, isYourWard: false, label: "Ana's tasks" });
  });
  it("recognizes my own character as my ward in a solo town", () => {
    const solo = resident("c", "Candi", "c", "c");
    expect(memberTasks({ ...town, members: [solo] }, solo).isYourWard).toBe(true);
  });
  it("does not expose a stale caretaker for someone outside the ring", () => {
    expect(memberTasks(town, { ...ana, in_ring: false })).toEqual({ caretaker: null, isYourWard: false, label: "No caretaker assigned yet" });
  });
  it("requires both ends of the current care relationship to match", () => {
    expect(memberTasks({ ...town, members: [{ ...candi, ward_id: "p" }, ana, paul] }, ana).isYourWard).toBe(false);
  });
});
