import { useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { createGroup, joinGroup, startGroup, type TownData } from "../lib/api";
import { Pixel, PixelText, headGrid, moodFromBars, tileScene } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { NotifySetup } from "./NotifySetup";
import { sfx } from "../lib/sound";
import { supabase } from "../lib/supabase";

export function inviteUrl(code: string) { return `${location.origin}/join/${code}`; }

export function NameGroup({ onDone, onJoin }: { onDone: () => void; onJoin?: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await createGroup(name.trim()); sfx("check"); onDone(); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <form className="screen follow-time" onSubmit={go}>
      <div className="step">Last step</div>
      <PixelText text="Name your town" />
      <p className="sub">Your friends will see this name. You'll get an invite link to paste in your group chat.</p>
      <div className="field"><label htmlFor="gn">Town name</label>
        <input id="gn" className="input" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Wednesday Walkers" required /></div>
      {err && <div className="err">{err}</div>}
      <div style={{ marginTop: "auto" }} />
      <button className="btn" disabled={busy || !name.trim()}>Make the town</button>
      {onJoin && <button type="button" className="linkbtn" onClick={onJoin}>I have an invite link instead</button>}
    </form>
  );
}

export function NeedInvite({ onJoined, onCreate }: { onJoined: () => void; onCreate?: () => void }) {
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const code = link.trim().split("/").pop()?.split("?")[0] || "";
    try { await joinGroup(code); onJoined(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <form className="screen follow-time" onSubmit={go}>
      <PixelText text="Almost there" />
      <p className="sub">You need an invite link from a friend to move into their town. Paste it here.</p>
      <input className="input" value={link} onChange={e => setLink(e.target.value)} placeholder="https://.../join/..." />
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={!link.trim()}>Join</button>
      {onCreate && <button type="button" className="linkbtn" onClick={onCreate}>Make a new town instead</button>}
      <button type="button" className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </form>
  );
}

export function InviteCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url = inviteUrl(code);
  async function share() {
    sfx("tap");
    if (navigator.share) { try { await navigator.share({ title: "Parasocial Network", text: "Move into my town on Parasocial Network:", url }); return; } catch { /* cancelled */ } }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="k">Invite link</div>
      <div className="invite">{url}</div>
      <div className="row">
        <button className="btn small" onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied" : "Copy link"}</button>
        {"share" in navigator && <button className="btn small ghost" onClick={share}>Share</button>}
      </div>
    </div>
  );
}

export function WaitingRoom({ town, onStarted }: { town: TownData; onStarted: () => void }) {
  const resident = town.members.find(m => m.id === town.me?.id);
  const g = town.group!;
  const [section, setSection] = useState<"Members" | "Invite" | "Device">("Members");
  const isCreator = g.creator_id === town.me?.id;
  const ready = town.members.filter(m => m.ready);
  const setup = town.members.filter(m => !m.ready);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frame = useFrame();
  const creator = town.members.find(m => m.id === g.creator_id);
  async function start() {
    setBusy(true); setErr(""); sfx("tap");
    try { await startGroup(); sfx("fanfare"); onStarted(); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <div className="screen follow-time">
      <div className="step">{g.name}</div>
      <PixelText text="Waiting room" />
      <SectionTabs sections={isCreator ? ["Members", "Invite", "Device"] : ["Members", "Device"]} selected={section} onSelect={setSection} label="Waiting room sections" />
      {section === "Invite" && <InviteCard code={g.invite_code} />}
      {section === "Device" && <><NotifySetup /><button className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button></>}
      {section === "Members" && <>
        {town.me?.look && <div className="center waiting-art"><Pixel grid={tileScene(town.me.look, { mood: moodFromBars(resident?.bars ?? 0), tomatoed: resident?.tomatoed, frame, hearts: true, w: 60, h: 50 })} scale={3} label="you" /></div>}
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="k">Moved in · {ready.length} of 12</div>
          <div className="heads">
            {ready.map(m => (
              <div className="head" key={m.id}>{m.look && <Pixel grid={headGrid(m.look, m)} scale={2} label={m.name} />}<span>{m.name}</span></div>
            ))}
          </div>
          {setup.length > 0 && <div className="sub2">Still setting up: {setup.map(m => m.name).join(", ")}</div>}
        </div>
        {err && <div className="err">{err}</div>}
        {isCreator ? (
          <>
            <p className="note">Start when everyone's in. The first week is short and runs until Sunday. People who join later wait at the bus stop until Monday.</p>
            <button className="btn" disabled={busy} onClick={start}>Start the week</button>
          </>
        ) : (
          <p className="note">Waiting for {creator?.name || "the town's creator"} to start the first week.</p>
        )}
      </>}
    </div>
  );
}
