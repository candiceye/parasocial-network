import { createRoot } from "react-dom/client";
import { Home } from "../../src/screens/Home";
import { DEFAULT_LOOK } from "../../src/pixel/character";
import type { Member, TownData } from "../../src/lib/api";
import "../../src/styles.css";
const q = new URLSearchParams(location.search);
Date.prototype.getHours = () => q.has("night") ? 22 : 17;
const state = { food: q.has("empty") ? 0 : 2, soap: q.has("empty") ? 0 : 2, tomatoes: q.has("empty") ? 0 : 2,
  clean: q.has("full") ? 3 : 1, fed: q.has("full") ? 3 : 1, careCalls: [] as any[], tomatoCalls: [] as any[], receipts: new Set<string>(), failed: false,
  splatted: new Set<string>(q.has("splatted") ? ["Ana", "Cy"] : []) };
(window as any).wardItemsFixture = state;
function town(): TownData {
  const members: Member[] = (q.has("solo") ? ["Ana"] : ["Ana", "Bob", "Cy"]).map((name, i, names) => ({
    id: name, name, look: DEFAULT_LOOK, pronouns: null, slot: i, leaving: false, ready: true, in_ring: !(q.has("bus") && name === "Cy"),
    ward_id: names[(i + 1) % names.length], caretaker_id: names[(i + names.length - 1) % names.length],
    clean: name === (q.has("solo") ? "Ana" : "Bob") ? state.clean : q.has("dirty") ? 0 : 2,
    fed: name === (q.has("solo") ? "Ana" : "Bob") ? state.fed : 2, dollars: i === 0 ? 20 : null,
    tomatoed: state.splatted.has(name), days: [], habit_names: ["Tea", "Move 20 min"],
  }));
  return { economy_version: q.has("wallets") ? 2 : undefined, today: "2026-11-25", week_start: "2026-11-23", members, last_ring: [],
    me: { ...members[0], food: state.food, soap: state.soap, tomatoes: state.tomatoes, group_id: "town", reveal_seen_week: "2026-11-23" },
    group: { id: "town", name: "Practice", invite_code: "ABC123", creator_id: "Ana", started_on: "2026-11-23", current_week: "2026-11-23", needs_rollover: false } };
}
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
  const body = JSON.parse(String(init?.body || "{}"));
  if (url.endsWith("/api/rollover")) return json({ ok: true });
  if (url.includes("/rest/v1/habit_logs")) return json([]);
  if (url.includes("/rest/v1/rpc/pn_member_day")) return json({ member_id: body.member_id, day: body.on_day, done: 0, total: 2, habits: [{ name: "Tea", done: false }, { name: "Move 20 min", done: false }] });
  if (url.includes("/rest/v1/rpc/use_care")) {
    state.careCalls.push(body);
    if (!state.receipts.has(body.request_id)) {
      if (body.target_id !== (q.has("solo") ? "Ana" : "Bob") || body.expected_week !== "2026-11-23") throw new Error("Wrong care target/week");
      if (body.item === "food") { state.food--; state.fed++; } else { state.soap--; state.clean++; }
      state.receipts.add(body.request_id);
    }
    if (q.has("fail") && !state.failed) { state.failed = true; throw new Error("Connection lost after use"); }
    return json({ quantity: body.item === "food" ? state.food : state.soap });
  }
  if (url.includes("/rest/v1/rpc/throw_tomato")) {
    state.tomatoCalls.push(body);
    if (!state.receipts.has(body.request_id)) { state.receipts.add(body.request_id); state.tomatoes--; state.splatted.add(body.target_id); }
    return json({ changed: true });
  }
  if (url.includes("/rest/") || url.includes("/auth/") || url.includes("/api/")) throw new Error("Unexpected API request: " + url);
  return realFetch(input, init);
};
const habits = ["Tea", "Move 20 min"].map((name, i) => ({ id: `habit-${i}`, name, position: i, starts_on: "2026-11-23", ends_on: null }));
const root = createRoot(document.querySelector("#root")!);
function render() { root.render(<main className="app"><Home town={town()} habits={habits} refresh={async () => render()} /></main>); }
render();
