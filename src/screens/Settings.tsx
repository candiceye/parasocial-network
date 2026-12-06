import { CloseButton } from "../ui/CloseButton";
import { TownSwitcher } from "./TownSwitcher";
import { TownManagement } from "./TownManagement";
import { useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { Pixel, PixelText } from "../ui/Pixel";
import { CLOTHES_HANGER, checkbox } from "../pixel/icons";
import { CROWN } from "../pixel/character";
import { NotifySetup } from "./NotifySetup";
import { DeleteAccount } from "./DeleteAccount";
import { InviteCard } from "./GroupSetup";
import { prefs } from "../lib/prefs";
import { setMusicOn, setSoundOn, sfx } from "../lib/sound";
import { setLeaving, updateProfile, type TownData } from "../lib/api";
import { supabase } from "../lib/supabase";
import { PRONOUN_OPTIONS, type Pronouns } from "../../shared/copy";

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="card toggle" onClick={() => onChange(!on)} role="switch" aria-checked={on}>
      <span>{label}</span><span className={`switch ${on ? "on" : ""}`}><i /></span>
    </button>
  );
}

export function Settings({ town, onClose, onEditLook, onReview, onBoard, onChanged, initialSection = "Profile" }: { town: TownData; onClose: () => void; onEditLook: () => void; onReview: () => void; onBoard?: () => void; onChanged: () => void; initialSection?: "Profile" | "Device" | "Town" }) {
  const me = town.me!;
  const [section, setSection] = useState<"Profile" | "Device" | "Town">(initialSection);
  const [sound, setSound] = useState(prefs.sound);
  const [music, setMusic] = useState(prefs.music);
  const [name, setName] = useState(me.name);
  const [pr, setPr] = useState<Pronouns>(me.pronouns);
  const [saved, setSaved] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [disbandActionTarget, setDisbandActionTarget] = useState<HTMLDivElement | null>(null);
  const [leaveErr, setLeaveErr] = useState("");
  async function changeLeaving(want: boolean) {
    setLeaveErr("");
    try { await setLeaving(want); setConfirmLeave(false); onChanged(); } catch (e: any) { setLeaveErr(e.message || "That didn't save. Try again."); }
  }
  const started = !!town.group?.current_week;
  const dirty = !!pr && !!name.trim() && (name.trim() !== me.name || pr !== me.pronouns);
  async function saveProfile() {
    await updateProfile(me.id, { display_name: name.trim().slice(0, 24) || me.name, pronouns: pr });
    setSaved("Saved."); sfx("check"); onChanged();
  }
  return (
    <div className="screen follow-time" style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}>
      <div className="row"><div className="step grow">{town.group?.name}</div><CloseButton  onClick={onClose} /></div>
      <PixelText text="Settings" />
      <SectionTabs sections={["Profile", "Device", "Town"] as const} selected={section} onSelect={setSection} label="Settings sections" />
      {section === "Device" && <>
        <Toggle label="Sound effects" on={sound} onChange={v => { setSound(v); setSoundOn(v); if (v) sfx("tap"); }} />
        <Toggle label="Music" on={music} onChange={v => { setMusic(v); setMusicOn(v); }} />
        <NotifySetup compact />
        <div className="settings-bottom-action"><DeleteAccount /></div>
      </>}
      {section === "Profile" && <>
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="field"><label htmlFor="sn">Name</label><input id="sn" className="input" value={name} maxLength={24} onChange={e => { setName(e.target.value); setSaved(""); }} /></div>
          <div className="field"><label>Pronouns</label>
            <div className="choice">
              {PRONOUN_OPTIONS.map(p => <button key={p.value} className={`pill ${pr === p.value ? "on" : ""}`} onClick={() => { setPr(p.value); setSaved(""); }}>{p.label}</button>)}
            </div>
          </div>
          <>{dirty && <button className="btn small profile-save" onClick={saveProfile}>Save</button>}{(!pr || saved) && <span className="sub2" role="status">{!pr ? "Pick your pronouns." : saved}</span>}</>
        </div>
        <button className="btn ghost" aria-label="Change my look" onClick={onEditLook}><span aria-hidden="true"><Pixel grid={CLOTHES_HANGER} scale={2} /></span>Change my look</button>
        {started && <button className="btn ghost" aria-label="Change habits" onClick={onReview}><span aria-hidden="true"><Pixel grid={checkbox(true)} scale={2} /></span>Change habits</button>}
        <div className="settings-bottom-action"><button className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button></div>
      </>}
      {section === "Town" && <>
        {town.group && !confirmDisband && <InviteCard code={town.group.invite_code} />}
        {onBoard && !confirmDisband && <button className="btn ghost" onClick={onBoard}><span aria-hidden="true"><Pixel grid={CROWN} scale={2} /></span>Caretaker ranking</button>}
        <TownManagement town={town} onChanged={onChanged} onDisband={onClose} onConfirmingChange={setConfirmDisband} disbandActionTarget={disbandActionTarget} />
        {!confirmDisband && <TownSwitcher town={town} onSwitched={() => { onChanged(); onClose(); }} />}
        {!confirmDisband && <div className="settings-town-footer">
        <div className="town-leave-action">
          {me.leaving ? (
            <><div className="sub">You're leaving the town on Monday.</div><button className="btn small ghost" onClick={() => void changeLeaving(false)}>Stay after all</button></>
          ) : confirmLeave ? (
            <><div className="sub">Are you sure you want to leave the town?</div><div className="sub2">{started ? "You'll leave when the new week starts on Monday." : "You'll leave the waiting room now."}</div>
              <div className="row"><button className="btn small ghost leave-town" onClick={() => void changeLeaving(true)}>Leave the town</button><button className="linkbtn" onClick={() => setConfirmLeave(false)}>Cancel</button></div></>
          ) : <button className="linkbtn leave-town" style={{ alignSelf: "flex-start" }} onClick={() => setConfirmLeave(true)}>Leave the town</button>}
          {leaveErr && <div className="err">{leaveErr}</div>}
        </div>
        <div className="town-disband-action" ref={setDisbandActionTarget} />
        </div>}
      </>}
    </div>
  );
}
