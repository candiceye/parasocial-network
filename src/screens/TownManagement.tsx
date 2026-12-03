import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { renameTown, disbandTown, type TownData } from "../lib/api";
import { sfx } from "../lib/sound";

/** Phone keyboards capitalize, add a trailing space, or curl apostrophes. Ignore all of that. */
const sameName = (typed: string, name: string) => {
  const norm = (v: string) => v.normalize("NFKC").replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
  return norm(typed) === norm(name);
};

export function TownManagement({ town, onChanged, onDisband, onConfirmingChange, disbandActionTarget }: {
  town: TownData; onChanged: () => void; onDisband?: () => void; onConfirmingChange?: (confirming: boolean) => void; disbandActionTarget?: HTMLElement | null;
}) {
  const [townName, setTownName] = useState(town.group?.name ?? "");
  const [confirmDisband, setConfirmDisband] = useState(false);
  useEffect(() => { onConfirmingChange?.(confirmDisband); }, [confirmDisband, onConfirmingChange]);
  const [confirmedName, setConfirmedName] = useState("");
  const [townBusy, setTownBusy] = useState(false);
  const [townError, setTownError] = useState("");
  const [townNotice, setTownNotice] = useState("");
  useEffect(() => {
    if (!townNotice) return;
    const timer = window.setTimeout(() => setTownNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [townNotice]);
  const townLock = useRef(false);
  const isCreator = town.group?.creator_id === town.me?.id;
  useEffect(() => {
    setTownName(town.group?.name ?? ""); setConfirmDisband(false); setConfirmedName(""); setTownError("");
  }, [town.group?.id, town.group?.name]);
  async function manageTown(disband: boolean) {
    const group = town.group;
    if (!group || !isCreator || townLock.current) return;
    if (disband && (!confirmDisband || !sameName(confirmedName, group.name))) return;
    const nextName = townName.trim();
    if (!disband && (!nextName || [...nextName].length > 40)) return;
    townLock.current = true; setTownBusy(true); setTownError(""); setTownNotice("");
    try {
      if (disband) await disbandTown(group.id, group.name);
      else await renameTown(group.id, nextName);
      await onChanged();
      if (disband) onDisband?.();
      else { setTownNotice("Town renamed."); sfx("check"); }
    } catch (e) {
      setTownError(e instanceof Error ? e.message : "Could not update the town. Try again.");
    } finally { townLock.current = false; setTownBusy(false); }
  }
  if (!isCreator || !town.group) return null;
  const canRename = !!townName.trim() && townName.trim() !== town.group.name;
  const disbandAction = <button className="linkbtn leave-town" disabled={townBusy} onClick={() => { setConfirmDisband(true); setTownError(""); setTownNotice(""); }}>Disband town</button>;
  return (<><section className="card pad town-management" aria-label="Town creator controls">
          {confirmDisband ? <>
            <strong>Disband {town.group.name}?</strong>
            <p className="sub2">Everyone will leave immediately. The town, its history, and its sign message will be deleted. This cannot be undone.</p>
            <p className="sub2">Everyone keeps their account, habits, BUX, and items. You can create a new town afterward.</p>
            <div className="field"><label htmlFor="confirm-town-name">Type {town.group.name} to confirm</label>
              <input id="confirm-town-name" className="input" value={confirmedName} disabled={townBusy} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={e => setConfirmedName(e.target.value)} /></div>
            <div className="row town-management-actions">
              <button className="btn small ghost leave-town" disabled={townBusy || !sameName(confirmedName, town.group.name)} onClick={() => void manageTown(true)}>{townBusy ? "Disbanding…" : "Disband permanently"}</button>
              <button className="linkbtn" disabled={townBusy} onClick={() => { setConfirmDisband(false); setConfirmedName(""); setTownError(""); }}>Cancel</button>
            </div>
          </> : <>
            <div className="field"><label htmlFor="town-name">Town name</label>
              <input id="town-name" className="input" maxLength={40} value={townName} disabled={townBusy} onChange={e => { setTownName(e.target.value); setTownNotice(""); }} /></div>
            {(canRename || disbandActionTarget === undefined) && <div className="row town-management-actions">
              {canRename && <button className="btn small" disabled={townBusy} onClick={() => void manageTown(false)}>{townBusy ? "Saving…" : "Rename town"}</button>}
              {disbandActionTarget === undefined && disbandAction}
            </div>}
          </>}
          {townError && <div className="err" role="alert">{townError}</div>}
          {townNotice && <div className="sub2" role="status">{townNotice}</div>}
        </section>
        {!confirmDisband && disbandActionTarget && createPortal(disbandAction, disbandActionTarget)}
      </>);
}
