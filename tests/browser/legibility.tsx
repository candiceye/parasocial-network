/* Local-only text-legibility fixture. No production writes. */
import { createRoot } from "react-dom/client";
import { DEFAULT_LOOK, HAIR_COLORS, SKINS, TOP_COLORS } from "../../src/pixel/character";
import { MemberSheet } from "../../src/screens/Sheets";
import { Auth } from "../../src/screens/Auth";
import { HabitsStep } from "../../src/screens/HabitsStep";
import { Home } from "../../src/screens/Home";
import type { Habit, Member, TownData } from "../../src/lib/api";
import { undoHabit as undoRule, type Health } from "../../shared/health";
import "../../src/styles.css";

const q = new URLSearchParams(location.search);
Date.prototype.getHours = () => q.get("phase") === "day" ? 12 : 0;
document.documentElement.dataset.phase = q.get("phase") === "day" ? "day" : "night";
document.documentElement.style.setProperty("--town-sky", q.get("phase") === "day" ? "#cfe8f4" : "#22284d");
const ward: Health = { clean: Number(q.get("clean") ?? 2), fed: Number(q.get("fed") ?? 3), splatted: false };
let bux = Number(q.get("bux") ?? 4);
const done = new Set((q.get("done") ?? "h0").split(",").filter(Boolean));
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
  return { today: "2026-11-25", week_start: "2026-11-23", me: { ...members[0], tomatoes: 1, group_id: "t", reveal_seen_week: "2026-11-23" } as any,
    group: { id: "t", name: "Everybody", invite_code: "", creator_id: "mira", started_on: "2026-11-23", current_week: "2026-11-23", needs_rollover: false }, members, last_ring: [] };
}
const habits: Habit[] = ["Walk the dog", "Read ten pages", "Stretch"].map((name, i) => ({ id: "h" + i, name, starts_on: "2026-11-01", ends_on: null, position: i }));
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  if (url.includes("/rest/v1/rpc/pn_history")) return json({events:[{id:"1",kind:"task",actor_id:"mira",actor_name:"Mira",target_name:"Jules",detail:"fed",occurred_at:"2026-11-25T12:00:00Z"}],nextCursor:null});
  if (url.includes("/rest/v1/habit_logs") && url.includes("created_at")) return json({ created_at: "2026-11-25T12:00:00Z" });
  if (url.includes("/rest/v1/habit_logs")) return json([...done].map(id => ({ habit_id: id, day: "2026-11-25" })));
  if (url.includes("/rest/v1/rpc/undo_habit")) {
    const { habit } = JSON.parse(String(init?.body ?? "{}"));
    const before = bux; done.delete(habit); bux -= 1; Object.assign(ward, undoRule(ward, "fed"));
    window.setTimeout(() => render(), 50);
    return json({ changed: true, improved: "fed", bux_refunded: 0, fed: ward.fed, dollars_before: before, dollars: bux });
  }
  if (url.includes("/rest/") || url.includes("/api/") || url.includes("/auth/")) return json([]);
  return realFetch(input, init);
};
const root = createRoot(document.querySelector("#root")!);
function render() { root.render(<main className="app">{q.get("screen") === "auth" ? <Auth invite="fixture" /> : q.get("screen") === "habits" ? <HabitsStep initial={["Walk", "Read"]} onDone={() => {}} /> : <Home town={town()} habits={habits} refresh={async () => render()} />}{q.has("resident") && <MemberSheet town={town()} member={town().members[Number(q.get("resident"))]} onClose={() => {}} onMemberChange={() => {}} onLog={() => {}} />}</main>); }
render();
