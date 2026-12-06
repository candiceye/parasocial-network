import { useEffect, useRef } from "react";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, PixelText, headGrid } from "../ui/Pixel";
import { DEFAULT_LOOK } from "../pixel/character";
import { currentAvatarBg } from "../pixel/phase";
import { prettyDay } from "../../shared/time";
import type { Board as BoardData, TownData } from "../lib/api";

/** Green from 80%, the same line that spares last place the dunce cap. */
const tone = (pct: number) => pct >= 80 ? "good" : pct >= 50 ? "okay" : "low";

/** The weekly caretaker leaderboard: how much of the week each person kept their ward doing fine. */
export function Board({ town, board, onClose }: { town: TownData; board: BoardData; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => { if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true }); };
  }, []);
  const bg = currentAvatarBg();
  return (
    <div className="screen follow-time" role="dialog" aria-modal="true" aria-label="Caretaker ranking" style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}
      onKeyDown={e => { if (e.key === "Escape") onClose(); }}>
      <div className="row"><div className="step grow">{town.group?.name}, week of {prettyDay(board.week_start)}</div><CloseButton ref={closeButton} onClick={onClose} /></div>
      <PixelText text="Caretakers" />
      <p className="sub2 board-note">How much of the week each person kept their ward doing fine.</p>
      <ol className="board">
        {board.rows.map((row, i) => {
          const you = row.caretaker_id === town.me?.id, dunce = row.caretaker_id === board.dunce_id, crown = row.caretaker_id === board.crown_id;
          return <li key={row.caretaker_id} className="board-row card" data-you={you || undefined}>
            <div className="board-rank">{i + 1}</div>
            <Pixel grid={headGrid(row.look ?? DEFAULT_LOOK, null, bg)} scale={2} label={crown ? `${row.name}, wearing the crown` : dunce ? `${row.name}, wearing the dunce cap` : row.name} />
            <div className="board-who">
              <div className="board-name">{row.name}{you ? " (you)" : ""}</div>
              <div className="sub2">{dunce ? "Gets the dunce cap" : `looked after ${row.ward_name}`}</div>
            </div>
            <div className="board-score">
              <span className="member-meter-description board-pct" data-tone={tone(row.pct)}>{row.pct}%</span>
              <span className="board-bar" aria-hidden="true"><span data-tone={tone(row.pct)} style={{ width: `${row.pct}%` }} /></span>
            </div>
          </li>;
        })}
      </ol>
      <p className="sub2 board-note">First place wears the crown until next Sunday. Last place wears the dunce cap and a potato sack, unless they scored 80% or more.</p>
    </div>
  );
}
