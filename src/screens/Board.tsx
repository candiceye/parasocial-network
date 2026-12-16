import { useEffect, useRef, useState } from "react";
import { Rules } from "./Rules";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, PixelText, headGrid } from "../ui/Pixel";
import { DEFAULT_LOOK } from "../pixel/character";
import { currentAvatarBg } from "../pixel/phase";
import { prettyDay } from "../../shared/time";
import type { Board as BoardData, TownData } from "../lib/api";

/** Green from 70%, the same line that spares last place the dunce cap. */
const tone = (pct: number) => pct >= 70 ? "good" : pct >= 50 ? "okay" : "low";

/** The caretaker ranking: how full each person kept their ward's two bars over the week so far. */
export function Board({ town, board, onClose }: { town: TownData; board: BoardData; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => { if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true }); };
  }, []);
  const bg = currentAvatarBg();
  const [rules, setRules] = useState(false);
  const mine = town.members.find(m => m.id === town.me?.id)?.look ?? town.me?.look ?? null;
  return (
    <>
    <div className="screen follow-time" inert={rules} role="dialog" aria-modal="true" aria-label="Ranking" style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}
      onKeyDown={e => { if (e.key === "Escape" && !rules) onClose(); }}>
      <div className="row"><div className="step grow">{town.group?.name}, week of {prettyDay(board.week_start)}</div>
        <button type="button" className="rules-bubble" aria-label="How the town works" aria-haspopup="dialog" onClick={() => setRules(true)}>?</button>
        <CloseButton ref={closeButton} onClick={onClose} /></div>
      <PixelText text="Ranking" />
      <p className="sub2 board-note">{board.week_start === town.week_start ? "How full each person has kept their ward's Clean and Fed bars this week." : "How full each person kept their ward's Clean and Fed bars last week."} Updated every night at 3am.</p>
      {board.week_start !== town.week_start && <p className="board-monday card">Today's crowns and dunce cap come from last week. Tonight at 3am they switch to this week, so the cap leaves if its wearer looks after their ward today.</p>}
      <ol className="board">
        {board.rows.map((row, i) => {
          const you = row.caretaker_id === town.me?.id, dunce = row.caretaker_id === board.dunce_id, crown = board.crown_ids.includes(row.caretaker_id);
          return <li key={row.caretaker_id} className="board-row card" data-you={you || undefined}>
            <div className="board-rank">{row.place ?? i + 1}</div>
            <Pixel grid={headGrid(row.look ?? DEFAULT_LOOK, null, bg)} scale={2} label={crown ? `${row.name}, wearing the crown` : dunce ? `${row.name}, wearing the dunce cap` : row.name} />
            <div className="board-who">
              <div className="board-name">{row.name}{you ? " (you)" : ""}</div>
              <div className="sub2">{dunce ? "Has the dunce cap" : `${board.week_start === town.week_start ? "looking" : "looked"} after ${row.ward_name}`}</div>
            </div>
            <div className="board-score">
              <span className="member-meter-description board-pct" data-tone={tone(row.pct)}>{row.pct}%</span>
              <span className="board-bar" aria-hidden="true"><span data-tone={tone(row.pct)} style={{ width: `${row.pct}%` }} /></span>
            </div>
          </li>;
        })}
      </ol>
      <p className="sub2 board-note">Up to 3 people tied for first share the crown. If more are tied, the last winner keeps it until someone pulls ahead. Last place wears the dunce cap and a potato sack, unless they are at 70% or more.</p>
    </div>
    {rules && <Rules look={mine} onClose={() => setRules(false)} />}
    </>
  );
}
