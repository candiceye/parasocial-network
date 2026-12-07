import { useEffect, useRef } from "react";
import { useModalStack } from "./useModalStack";
import { CloseButton } from "./CloseButton";
import { Pixel, headGrid } from "./Pixel";
import type { Look } from "../pixel/character";

export type AwardChange = { title: string; detail: string };
type Held = { crown: boolean; dunce: boolean };

/** What changed for this person since the standing they last saw. One notice at most; the cap comes first. */
/** `lastWeek` is true on Monday, when the standing is the final one for the week that just ended. */
export function awardChange(before: Held, now: Held, leader: string | null, lastWeek = false): AwardChange | null {
  if (now.dunce && !before.dunce) return { title: "You got the dunce cap", detail: lastWeek ? "You were last place last week. Look after your ward today and it can leave you tomorrow." : "Last place this week so far. It moves every night at 3am." };
  if (now.crown && !before.crown) return { title: "You got the crown", detail: lastWeek ? "Top caretaker last week" : "Top caretaker this week so far" };
  if (!now.crown && before.crown) return { title: "You lost the crown", detail: leader ? `${leader} is ahead of you now` : "Nobody has it right now" };
  if (!now.dunce && before.dunce) return { title: "The dunce cap moved on", detail: "You are out of last place" };
  return null;
}

/** Shown in the center of Home after the daily check-in reward, when the crown or dunce cap changed for you. */
export function AwardNotice({ change, look, onDismiss }: { change: AwardChange; look: Look | null; onDismiss: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useModalStack(dialog);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  return <div className="daily-check-in-backdrop" role="presentation" onClick={onDismiss}>
    <div ref={dialog} className="daily-check-in card" role="dialog" aria-modal="true" aria-labelledby="award-notice-title" onClick={e => e.stopPropagation()}>
      <CloseButton ref={close} type="button" className="daily-check-in-close" aria-label="Close" onClick={onDismiss} />
      {look && <Pixel grid={headGrid(look, null, null)} scale={6} label="You" />}
      <strong id="award-notice-title">{change.title}</strong>
      <span>{change.detail}</span>
    </div>
  </div>;
}
