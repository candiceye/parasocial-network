import { useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { PixelText } from "../ui/Pixel";
import { NotifySetup } from "./NotifySetup";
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

export function Settings({ town, onClose, onEditLook, onReview, onChanged }: { town: TownData; onClose: () => void; onEditLook: () => void; onReview: () => void; onChanged: () => void }) {
  const me = town.me!;
  const [section, setSection] = useState<"Profile" | "Device" | "Town">("Profile");
  const [sound, setSound] = useState(prefs.sound);
  const [music, setMusic] = useState(prefs.music);
  const [name, setName] = useState(me.name);
  const [pr, setPr] = useState<Pronouns>(me.pronouns);
  const [saved, setSaved] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const started = !!town.group?.current_week;
  const dirty = !!pr && (name.trim() !== me.name || pr !== me.pronouns);
  async function saveProfile() {
    await updateProfile(me.id, { display_name: name.trim().slice(0, 24) || me.name, pronouns: pr });
    setSaved("Saved."); sfx("check"); onChanged();
  }
  return (
    <div className="screen follow-time" style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}>
      <div className="row"><div className="step grow">{town.group?.name}</div><button className="x" onClick={onClose}>Close</button></div>
      <PixelText text="Settings" />
      <SectionTabs sections={["Profile", "Device", "Town"] as const} selected={section} onSelect={setSection} label="Settings sections" />
      {section === "Device" && <>
        <Toggle label="Sound effects" on={sound} onChange={v => { setSound(v); setSoundOn(v); if (v) sfx("tap"); }} />
        <Toggle label="Music" on={music} onChange={v => { setMusic(v); setMusicOn(v); }} />
        <NotifySetup compact />
      </>}
      {section === "Profile" && <>
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="field"><label htmlFor="sn">Name</label><input id="sn" className="input" value={name} maxLength={24} onChange={e => setName(e.target.value)} /></div>
          <div className="field"><label>Pronouns</label>
            <div className="choice">
              {PRONOUN_OPTIONS.map(p => <button key={p.value} className={`pill ${pr === p.value ? "on" : ""}`} onClick={() => setPr(p.value)}>{p.label}</button>)}
            </div>
          </div>
          <div className="row"><button className={`btn small ${dirty ? "" : "ghost"}`} disabled={!dirty} onClick={saveProfile}>Save</button><span className="sub2">{!pr ? "Pick your pronouns." : saved}</span></div>
        </div>
        <button className="btn ghost" onClick={onEditLook}>Change my look</button>
        {started && <button className="btn ghost" onClick={onReview}>Change habits for next week</button>}
      </>}
      {section === "Town" && <>
        {town.group && <InviteCard code={town.group.invite_code} />}
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {me.leaving ? (
            <><div className="sub">You're leaving the town on Monday.</div><button className="btn small ghost" onClick={async () => { await setLeaving(false); onChanged(); }}>Stay after all</button></>
          ) : confirmLeave ? (
            <><div className="sub">{started ? "You'll leave when the new week starts on Monday." : "You'll leave the waiting room now."}</div>
              <div className="row"><button className="btn small" onClick={async () => { await setLeaving(true); setConfirmLeave(false); onChanged(); }}>Leave the town</button><button className="linkbtn" onClick={() => setConfirmLeave(false)}>Cancel</button></div></>
          ) : <button className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={() => setConfirmLeave(true)}>Leave the town</button>}
        </div>
        <button className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </>}
    </div>
  );
}
