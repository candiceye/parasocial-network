import { createRoot } from "react-dom/client";
import { DEFAULT_LOOK } from "../../src/pixel/character";
import { Home } from "../../src/screens/Home";
import type { TownData, Member } from "../../src/lib/api";
import { drawTown } from "../../src/pixel/town";
import "../../src/styles.css";

const date = "2026-11-23";
const members: Member[] = ["Mira", "Jules", "Rowan"].map((name, slot) => ({
  name, slot, id: name, pronouns: null, look: DEFAULT_LOOK, leaving: false,
  ready: true, in_ring: true, ward_id: "Mira", caretaker_id: "Mira",
  clean: [3, 1, 0][slot], fed: [3, 2, 0][slot], dollars: 3, tomatoed: false, days: Array.from({ length: 7 }, (_, i) => ({
    day: `2026-11-${23 + i}`, done: i === 0 ? 2 : null, total: 3,
  })),
}));
if (location.search.includes("single")) members.splice(1);
const me = members[0];
const town: TownData = {
  today: date, week_start: date, me: { ...me, tomatoes: 0, group_id: "town", reveal_seen_week: date },
  group: { id: "town", name: "Everybody", invite_code: "", creator_id: me.id, started_on: date, current_week: date, needs_rollover: false },
  members: [...members].reverse(), last_ring: [],
};
const scene = drawTown(members.map(m => ({ ...m, look: DEFAULT_LOOK, status: "in" as const, health: { clean: m.clean!, fed: m.fed!, splatted: false }, highlight: false })), 0, "day");
export function point(id: string, home = false) {
  const world = document.querySelector(".world")!.getBoundingClientRect();
  const a = scene.anchors[id];
  if (!home) return { x: world.left + a.x * 2, y: world.top + (a.y + 19) * 2 };
  for (let y = 0; y < scene.L.H; y++) {
    for (let x = 0; x < scene.L.W; x++) {
      if (scene.grid.own?.[y][x] === id && scene.grid.lay?.[y][x] !== "c") {
        return { x: world.left + x * 2 + 1, y: world.top + y * 2 + 1 };
      }
    }
  }
  throw Error("Missing home");
}
createRoot(document.querySelector("#root")!).render(<main className="app"><Home town={town} habits={[]} refresh={async () => {}} /></main>);
