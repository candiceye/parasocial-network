import { createRoot } from "react-dom/client";
import { WaitingRoom } from "../../src/screens/GroupSetup";
import { Settings } from "../../src/screens/Settings";
import type { TownData } from "../../src/lib/api";
import { DEFAULT_LOOK } from "../../src/pixel/character";
import "../../src/styles.css";
const query = new URLSearchParams(location.search);
document.documentElement.dataset.phase = query.get("phase") || "day";
let name = "Test town", gone = false;
const calls: string[] = [];
const me = { id: query.has("member") ? "resident" : "creator", name: "Candi", pronouns: "she", leaving: false, look: DEFAULT_LOOK, ready: true };
const root = createRoot(document.querySelector("#root")!);
(window as any).townSettingsFixture = { calls };
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const body = JSON.parse(String(init?.body || "{}"));
  if (url.endsWith("/rename_town")) { calls.push("rename"); name = body.new_name; }
  else if (url.endsWith("/disband_town")) { calls.push("disband"); gone = true; }
  else throw new Error("Unexpected network request");
  return new Response("null", { headers: { "Content-Type": "application/json" } });
};
function render() {
  const town = { me, members: [me], group: { id: "town-id", creator_id: "creator", name, current_week: query.has("waiting") ? null : "2026-11-23", invite_code: "ABC123" },
    towns: query.has("towns") ? [
      { id: "town-id", name, creator_id: "creator", current_week: "2026-11-23", member_count: 6, selected: true },
      { id: "other", name: "Wednesday Walkers", creator_id: "x", current_week: null, member_count: 3, selected: false },
    ] : [{ id: "town-id", name, creator_id: "creator", current_week: "2026-11-23", member_count: 1, selected: true }] } as unknown as TownData;
  root.render(<main className="app">{gone ? <div className="screen">Create a town</div> : query.has("waiting") ? <WaitingRoom town={town} onStarted={render} /> : <Settings town={town} onClose={() => {}} onEditLook={() => {}} onReview={() => {}} onChanged={render} />}</main>);
}
render();
