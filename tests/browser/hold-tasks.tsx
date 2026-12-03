import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemberSheet } from "../../src/screens/Sheets";
import { DEFAULT_LOOK } from "../../src/pixel/character";
import type { Member, TownData } from "../../src/lib/api";
import "../../src/styles.css";

document.documentElement.dataset.phase = new URLSearchParams(location.search).get("phase") ?? "afternoon";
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
const done = new Set<string>();
const stats = { checks: 0, undos: 0, vibrations: [] as number[] };
(window as any).holdTaskFixture = stats;
Object.defineProperty(navigator, "vibrate", { configurable: true, value: (duration: number) => { stats.vibrations.push(duration); return true; } });
const habits = ["Tea", "Move 20 min", "Read 10 pages"].map((name, i) => ({ id: `habit-${i}`, name, position: i, starts_on: "2026-11-23", ends_on: null }));
const json = (data: unknown) => Promise.resolve(new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } }));
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes("/rest/v1/rpc/log_habit")) {
    stats.checks++;
    done.add(JSON.parse(String(init?.body)).habit);
    return new Promise(resolve => setTimeout(() => resolve(new Response(JSON.stringify({ changed: true, ward: "Bob", dollars: 1 }), { headers: { "Content-Type": "application/json" } })), 150));
  }
  if (url.includes("/rest/v1/rpc/undo_habit")) {
    stats.undos++; done.delete(JSON.parse(String(init?.body)).habit);
    return json({ changed: true, dollars_before: 1, dollars: 0 });
  }
  if (url.includes("/rest/v1/habit_logs")) {
    return json(url.includes("created_at") ? { created_at: "2026-11-25T12:00:00Z" } : [...done].map(habit_id => ({ habit_id, day: town.today })));
  }
  if (url.includes("/rest/v1/rpc/pn_member_day")) {
    const { member_id, on_day } = JSON.parse(String(init?.body));
    return json({ member_id, day: on_day, done: 1, total: 3, habits: habits.map((h, i) => ({ name: h.name, done: i === 2 })) });
  }
  if (url.includes("/rest/") || url.includes("/auth/") || url.includes("/api/")) throw new Error("Unexpected API request");
  return realFetch(input, init);
};
function Fixture() {
  const [memberId, setMemberId] = useState("Bob");
  return <main className="app"><MemberSheet town={town} member={members.find(m => m.id === memberId)!} habits={habits}
    onClose={() => {}} onLog={() => {}} onMemberChange={setMemberId} /></main>;
}
createRoot(document.querySelector("#root")!).render(<Fixture />);
