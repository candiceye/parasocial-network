import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemberSheet } from "../../src/screens/Sheets";
import { DEFAULT_LOOK } from "../../src/pixel/character";
import type { Member, MemberDay, TownData } from "../../src/lib/api";
import "../../src/styles.css";

document.documentElement.dataset.phase = new URLSearchParams(location.search).get("phase") === "night" ? "night" : "day";
const members: Member[] = ["Ana", "Bob"].map((name, index) => ({
  id: name, name, pronouns: null, look: DEFAULT_LOOK, slot: index, leaving: false,
  ready: true, in_ring: true, ward_id: index ? "Ana" : "Bob", caretaker_id: index ? "Ana" : "Bob",
  clean: 2, fed: 3, dollars: index ? null : -1, tomatoed: false,
  habit_names: ["Walk", "Read", "Stretch"],
  days: Array.from({ length: 7 }, (_, i) => ({ day: `2026-11-${23 + i}`, done: i <= 2 ? 1 : null, total: 3 })),
}));
const town: TownData = {
  today: "2026-11-25", week_start: "2026-11-23", members, last_ring: [],
  me: { ...members[0], tomatoes: 0, group_id: "town", reveal_seen_week: "2026-11-23" },
  group: { id: "town", name: "Town", invite_code: "", creator_id: "Ana", started_on: "2026-11-23", current_week: "2026-11-23", needs_rollover: false },
};
type Pending = { memberId: string; day: string; resolve: (response: Response) => void };
const pending: Pending[] = [];
export function pendingRequests() { return pending.map(({ memberId, day }) => ({ memberId, day })); }
export function respond(memberId: string, day: string, fail = false, done = true) {
  const index = pending.findIndex(r => r.memberId === memberId && r.day === day);
  if (index === -1) throw new Error("No matching pending request");
  const [request] = pending.splice(index, 1);
  const details: MemberDay = { member_id: memberId, day, done: done ? 1 : 0, total: 3, habits: [
    { name: day.endsWith("23") ? "Monday's old habit" : "Walk the dog", done },
    { name: "Read ten pages of a very long book before bed", done: false }, { name: "Stretch", done: false },
  ] };
  request.resolve(new Response(JSON.stringify(fail ? { message: "Could not load this day." } : details), {
    status: fail ? 400 : 200, headers: { "Content-Type": "application/json" },
  }));
}
(window as any).memberDetailsFixture = { pendingRequests, respond };
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes("/rest/v1/rpc/pn_member_day")) {
    const { member_id, on_day } = JSON.parse(String(init?.body));
    return new Promise<Response>(resolve => pending.push({ memberId: member_id, day: on_day, resolve }));
  }
  if (url.includes("/rest/") || url.includes("/auth/") || url.includes("/api/")) throw new Error("Unexpected API request");
  return realFetch(input, init);
};
function Fixture() {
  const [memberId, setMemberId] = useState("Bob");
  return <main className="app"><MemberSheet town={town} member={members.find(m => m.id === memberId)!}
    onClose={() => {}} onLog={() => {}} onMemberChange={setMemberId} /></main>;
}
createRoot(document.querySelector("#root")!).render(<Fixture />);
