import { CloseButton } from "../ui/CloseButton";
import { Pixel, headGrid } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { Sheet } from "./Sheets";
import { BOWL, BUBBLE, DOLLAR_BILL } from "../pixel/icons";
import { dogSprite } from "../pixel/dog";
import { currentAvatarBg } from "../pixel/phase";
import { healthOf, statusChip } from "../../shared/health";
import { welfareDays, welfareState, type WelfareVisit } from "../../shared/welfare";
import type { TownData } from "../lib/api";

const SAYS: Record<string, string> = { Pooped: "pooped", Stinky: "is stinky", Starving: "is starving", Hungry: "is hungry", Tomatoed: "got tomatoed", Fine: "is doing fine", Shiny: "is shiny" };

/** The card behind the dogs: what the caretaker is holding, and how their ward is doing. */
export function WelfareSheet({ visit, town, onClose }: { visit: WelfareVisit; town: TownData; onClose: () => void }) {
  const frame = useFrame();
  const owner = town.members.find(m => m.id === visit.caretaker_id), wardM = town.members.find(m => m.id === visit.ward_id);
  if (!owner || !wardM) return null;
  const mine = owner.id === town.me?.id, health = healthOf(wardM);
  const holding: [typeof DOLLAR_BILL, string][] = [[DOLLAR_BILL, `${visit.bux} BUX`], [BOWL, `${visit.food} Food`], [BUBBLE, `${visit.soap} Soap`]];
  return (
    <Sheet onClose={onClose} label="Welfare check">
      <div className="row"><div className="step grow">Welfare check</div><CloseButton onClick={onClose} /></div>
      <div className="row" style={{ gap: 12, alignItems: "center" }}>
        <div style={{ background: currentAvatarBg(), padding: "6px 8px", flex: "none" }}><Pixel grid={dogSprite(0, Math.floor(frame / 3) % 2 ? "red" : "blue")} scale={3} label="welfare dog" /></div>
        <div className="sub grow">{mine ? "You" : <b>{owner.name}</b>} can afford to look after <b>{wardM.name}</b>, but {wardM.name} has been {welfareState(visit)} for {welfareDays(visit.since)}.</div>
      </div>
      <div className="card pad"><div className="k" style={{ marginBottom: 6 }}>{mine ? "You have" : `${owner.name} has`}</div>
        <div className="row" style={{ gap: 14, flexWrap: "wrap" }}>
          {holding.map(([art, label]) => <div className="row" key={label} style={{ gap: 6, alignItems: "center" }}><Pixel grid={art} scale={2} /><span className="sub">{label}</span></div>)}
        </div>
      </div>
      <div className="card pad"><div className="k" style={{ marginBottom: 6 }}>{mine ? "Your ward" : "Their ward"}</div>
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          {wardM.look && <Pixel grid={headGrid(wardM.look, health, currentAvatarBg())} scale={2} label={wardM.name} />}
          <span className="sub">{wardM.name} {health ? SAYS[statusChip(health).text] ?? "needs care" : "needs care"}</span>
        </div>
      </div>
      <p className="sub2">The dogs leave once {wardM.name} is no longer {welfareState(visit, "or")}.</p>
    </Sheet>
  );
}
