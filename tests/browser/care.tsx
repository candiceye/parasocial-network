/* Local-only sign flow fixture. Persisted mock server state models a reload. */
import { createRoot } from "react-dom/client";
import { DEFAULT_LOOK, HAIR_COLORS, SKINS, TOP_COLORS } from "../../src/pixel/character";
import { Home } from "../../src/screens/Home";
import type { Habit, Member, TownData } from "../../src/lib/api";
import { undoHabit as undoRule, type Health } from "../../shared/health";
import "../../src/styles.css";

const q = new URLSearchParams(location.search);
if (q.has("phase")) Date.prototype.getHours = () => q.get("phase") === "night" ? 22 : 12;
const initialWard: Health = { clean: Number(q.get("clean") ?? 2), fed: Number(q.get("fed") ?? 3), splatted: false };
const stateKey = "pn-care-test-server";
const server = JSON.parse(sessionStorage.getItem(stateKey) || '{"bux":12,"signs":0,"board":null,"receipts":{},"failed":{}}');
const ward: Health = server.ward || initialWard;
server.food ??= 0; server.soap ??= 0;
let bux = server.bux;
let board = server.board;
function save() { server.bux = bux; server.board = board; server.ward = ward; server.done = [...done]; sessionStorage.setItem(stateKey, JSON.stringify(server)); }
const done = new Set<string>(server.done || []);
const days = (n: number) => Array.from({ length: 7 }, (_, i) => ({ day: `2026-11-${23 + i}`, done: i < 3 ? (i === 2 ? n : 3) : null, total: 3 }));
const looks = [DEFAULT_LOOK, { ...DEFAULT_LOOK, hair: "Short" as const, hairColor: HAIR_COLORS[1], skin: SKINS[3], outfit: "Tee" as const, top: TOP_COLORS[3], facialHair: "Beard" as const },
  { ...DEFAULT_LOOK, hair: "Bun" as const, hairColor: HAIR_COLORS[3], skin: SKINS[1], top: TOP_COLORS[2] }, { ...DEFAULT_LOOK, hair: "Afro" as const, skin: SKINS[4], top: TOP_COLORS[6] }];
function town(): TownData {
  const mk = (id: string, name: string, slot: number, h: Health | null, wardId: string | null, caretaker: string | null, pronouns: Member["pronouns"]): Member => ({
    id, name, slot, pronouns, look: looks[slot], leaving: false, ready: true, in_ring: !!h, ward_id: wardId, caretaker_id: caretaker,
    clean: h ? h.clean : null, fed: h ? h.fed : null, tomatoed: !!h?.splatted, dollars: id === "mira" ? bux : 2, days: days(done.size), habit_names: ["Walk", "Read", "Stretch"],
  });
  const members = [mk("mira", "Mira", 0, { clean: 3, fed: 3, splatted: false }, "jules", "rowan", "she"), mk("jules", "Jules", 1, ward, "rowan", "mira", "he"),
    mk("rowan", "Rowan", 2, { clean: 2, fed: 1, splatted: false }, "mira", "jules", "they"), mk("dan", "Dan", 3, null, null, null, null)];
  return { today: "2026-11-25", week_start: "2026-11-23", me: { ...members[0], tomatoes: 1, signs: server.signs, food: server.food, soap: server.soap, group_id: "t", reveal_seen_week: "2026-11-23" } as any,
    group: { billboard: board, id: "t", name: "Everybody", invite_code: "", creator_id: "mira", started_on: "2026-11-23", current_week: "2026-11-23", needs_rollover: false }, members, last_ring: [] };
}
const habits: Habit[] = ["Walk the dog", "Read ten pages", "Stretch"].map((name, i) => ({ id: "h" + i, name, starts_on: "2026-11-01", ends_on: null, position: i }));
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  if (url.endsWith("/api/rollover")) return json({ok:true});
  if (url.includes("/rest/v1/rpc/log_habit")) {
    const body = JSON.parse(String(init?.body)); const changed = !done.has(body.habit);
    if (changed) { done.add(body.habit); bux++; save(); }
    return json({ changed, ward: "jules", improved: null, dollars: bux });
  }
  if (url.includes("/rest/v1/rpc/buy_care") || url.includes("/rest/v1/rpc/use_care")) {
    const body = JSON.parse(String(init?.body)); const op = url.includes("/buy_care") ? "buy" : "use";
    const meter = body.item === "food" ? "fed" : "clean";
    if (!server.receipts[body.request_id]) {
      if ((op === "buy" && bux < 1) || (op === "use" && (server[body.item] < 1 || ward[meter] >= 3)))
        return new Response(JSON.stringify({code:"P0001",message:"That meter is already full."}), {status:400,headers:{"Content-Type":"application/json"}});
      if (op === "buy") { bux--; server[body.item]++; }
      else { server[body.item]--; ward[meter]++; if (meter === "clean") ward.splatted=false; }
      server.receipts[body.request_id] = { quantity: server[body.item] };
    }
    save();
    if (q.get("fail") === "1" && !server.failed[op]) {
      server.failed[op]=true; save(); throw new Error("Connection lost after " + op);
    }
    return json(server.receipts[body.request_id]);
  }
  if (url.includes("/rest/v1/rpc/buy_sign") || url.includes("/rest/v1/rpc/use_sign")) {
    const body = JSON.parse(String(init?.body));
    const op = url.includes("/buy_sign") ? "buy" : "use";
    if (!server.receipts[body.request_id]) {
      if (op === "buy") { bux -= 3; server.signs++; }
      else { board = body.message; server.signs--; }
      server.receipts[body.request_id] = { signs: server.signs, food: server.food, soap: server.soap, dollars: bux, message: board };
    }
    save();
    if (q.get("fail") === "1" && !server.failed[op]) {
      server.failed[op] = true; save(); throw new Error("Connection lost after " + op);
    }
    return json(server.receipts[body.request_id]);
  }
  if (url.includes("/rest/v1/habit_logs") && url.includes("created_at")) return json({ created_at: "2026-11-25T12:00:00Z" });
  if (url.includes("/rest/v1/habit_logs")) return json([...done].map(id => ({ habit_id: id, day: "2026-11-25" })));
  if (url.includes("/rest/v1/rpc/undo_habit")) {
    const { habit } = JSON.parse(String(init?.body ?? "{}"));
    const before = bux; done.delete(habit); bux -= 1; Object.assign(ward, undoRule(ward, "fed"));
    window.setTimeout(() => render(), 50);
    return json({ changed: true, improved: "fed", bux_refunded: 0, fed: ward.fed, dollars_before: before, dollars: bux });
  }
  return realFetch(input, init);
};
const root = createRoot(document.querySelector("#root")!);
function render() { root.render(<main className="app"><Home town={town()} habits={habits} refresh={async () => render()} /></main>); }
render();
