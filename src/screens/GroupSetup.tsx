import { EntrySkyline } from "../ui/EntrySkyline";
import { SetupBack } from "../ui/CloseButton";
import { DeleteAccount } from "./DeleteAccount";
import { HoldButton } from "../ui/HoldButton";
import { TownView } from "./TownView";
import { TownSwitcher } from "./TownSwitcher";
import { TownManagement } from "./TownManagement";
import { useEffect, useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { createGroup, joinGroup, setLeaving, startGroup, updateProfile, type TownData } from "../lib/api";
import { Pixel, PixelText, characterScene } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { NotifySetup } from "./NotifySetup";
import { sfx } from "../lib/sound";
import { supabase } from "../lib/supabase";
import { phaseForHour, type Phase } from "../../shared/time";
import { currentSheetShadow, PHASES } from "../pixel/phase";
import { Customizer } from "./Customizer";
import { Sheet } from "./Sheets";

export function NameGroup({ onDone, onJoin, onCancel }: { onDone: () => void; onJoin?: () => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true); setErr("");
    try { await createGroup(name.trim()); sfx("check"); onDone(); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <form className="screen follow-time entry-screen town-setup" onSubmit={go}>
      <EntrySkyline />
      {onCancel && <SetupBack onClick={onCancel} />}
      <div className="step">New town</div>
      <PixelText text="Name your town" />
      <div className="field"><label htmlFor="gn">Town name</label>
        <input id="gn" className="input" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Frog Pod" required /></div>
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={busy || !name.trim()}>Make the town</button>
      {onJoin && <button type="button" className="linkbtn" onClick={onJoin}>I already have a town code</button>}
    </form>
  );
}

export function NeedInvite({ initialCode = "", onJoined, onCreate, onCancel }: { initialCode?: string; onJoined: () => void; onCreate?: () => void; onCancel?: () => void }) {
  const [code, setCode] = useState(initialCode.trim().toUpperCase());
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await joinGroup(code.trim()); onJoined(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <form className="screen follow-time entry-screen town-setup" onSubmit={go}>
      <EntrySkyline />
      {onCancel && <SetupBack onClick={onCancel} />}
      <PixelText text="Join a town" />
      <p className="sub">Enter the 6 character code from your friend.</p>
      <input className="input invite-code-input" value={code} onChange={e => setCode(e.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 6))} placeholder="ABC123" autoCapitalize="characters" autoComplete="off" maxLength={6} aria-label="Town code" />
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={code.length !== 6}>Join town</button>
      {onCreate && <button type="button" className="linkbtn" onClick={onCreate}>Create a new town instead</button>}
    </form>
  );
}

export function InviteCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    sfx("tap");
    const url = new URL("/", location.origin);
    url.searchParams.set("invite", code);
    const text = `Join my town with code ${code}`;
    if (navigator.share) {
      try { await navigator.share({ title: "Parasocial Network", text, url: url.href }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    await navigator.clipboard?.writeText(`${text}\n${url.href}`).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="k">Town code</div>
      <div className="invite invite-code"><span>{code}</span></div>
      <div className="row invite-actions">
        <button className="btn small" onClick={async () => { await navigator.clipboard?.writeText(code).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied" : "Copy code"}</button>
        {"share" in navigator && <button className="btn small ghost" onClick={share}>Share</button>}
      </div>
    </div>
  );
}

export function WaitingRoom({ town, onStarted }: { town: TownData; onStarted: () => void }) {
  const g = town.group!;
  const [section, setSection] = useState<"Members" | "Device" | "Town">("Members");
  const isCreator = g.creator_id === town.me?.id;
  const ready = town.members.filter(m => m.ready);
  const setup = town.members.filter(m => !m.ready);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const frame = useFrame();
  const creator = town.members.find(m => m.id === g.creator_id);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [disbandActionTarget, setDisbandActionTarget] = useState<HTMLDivElement | null>(null);
  const [editingLook, setEditingLook] = useState(false);
  // The header button only appears when there is another town to go to.
  const hasOtherTown = (town.towns?.length ?? 0) > 1;
  const [phase, setPhase] = useState<Phase>(() => phaseForHour(new Date().getHours()));
  useEffect(() => {
    const update = () => {
      const next = phaseForHour(new Date().getHours());
      setPhase(next);
      document.documentElement.dataset.phase = next;
      document.documentElement.style.setProperty("--town-sky", PHASES[next].sky);
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", PHASES[next].sky);
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  async function leave() {
    setBusy(true); setErr("");
    try { await setLeaving(true); onStarted(); } catch (e: any) { setErr(e.message || "Could not leave. Try again."); setBusy(false); }
  }
  async function start() {
    if (!isCreator || busy) return;
    setBusy(true); setErr(""); sfx("tap");
    try { await startGroup(); sfx("fanfare"); onStarted(); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <>
    <div className="waiting-town-background" aria-hidden="true">
      <TownView members={[]} wardId={null} meId="" phase={phase} frame={frame} started={false}
        focusId={null} billboard={`WELCOME TO ${g.name}`} onTap={() => {}} />
    </div>
    <div className="screen follow-time waiting-room" inert={editingLook || undefined} aria-hidden={editingLook || undefined}>
      <div className="step">{g.name}</div>
      <div className="waiting-title"><PixelText text="Waiting room" max={hasOtherTown ? Math.min(340, window.innerWidth - 168) : 340} />
        {hasOtherTown && <TownSwitcher compact town={town} onSwitched={onStarted} />}</div>
      <SectionTabs sections={isCreator ? ["Members", "Device", "Town"] : ["Members", "Device"]} selected={section} onSelect={setSection} label="Waiting room sections" />
      {section === "Members" && isCreator && <p className="card pad note">Wait until everyone's in to start. The first week is short and runs until Sunday. People may join later and wait at the bus stop until Monday.</p>}
      {section === "Members" && isCreator && <InviteCard code={g.invite_code} />}
      {section === "Town" && <>
        <TownManagement town={town} onChanged={onStarted} onConfirmingChange={setConfirmDisband} disbandActionTarget={disbandActionTarget} />
        {!confirmDisband && <div className="waiting-town-footer">
          {!hasOtherTown && <TownSwitcher town={town} onSwitched={onStarted} />}
          <div className="town-disband-action" ref={setDisbandActionTarget} />
        </div>}
      </>}
      {section === "Device" && <><NotifySetup />
        <div className="waiting-device-footer">
          <button className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button>
          <DeleteAccount />
        </div>
      </>}
      {section === "Members" && <div className="waiting-members-panel">
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="waiting-head"><div className="k">Waiting · {ready.length} of 12</div>
            {!isCreator && !confirmLeave && <button type="button" className="linkbtn leave-town" onClick={() => setConfirmLeave(true)}>Leave room</button>}</div>
          <div className="heads waiting-people">
            {ready.map((m, index) => {
              const avatar = m.look && <Pixel grid={characterScene(m.look, { health: null, frame: frame + index * 3, w: 24, h: 32, cx: 12, shadow: currentSheetShadow() })} scale={3} label={m.name} />;
              return <div className="head" key={m.id}>
                {m.id === town.me?.id ? <button type="button" className="waiting-person" onClick={() => setEditingLook(true)} aria-label="Change your appearance">{avatar}</button> : avatar}
                <span>{m.name}</span>
              </div>;
            })}
          </div>
          {setup.length > 0 && <div className="sub2">Still setting up: {setup.map(m => m.name).join(", ")}</div>}
        </div>
        {err && <div className="err">{err}</div>}
        {isCreator ? (
          <>
            <div className="waiting-start"><HoldButton disabled={busy} onComplete={() => void start()}>{busy ? "Starting the town…" : "Hold to start the town"}</HoldButton></div>
          </>
        ) : (
          <>
            <p className="card pad note">Waiting for {creator?.name || "the town's creator"} to start the first week.</p>
            <button className="btn host-only" disabled>Only host can start</button>
            {confirmLeave ? (
              <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="sub">Leave the waiting room? You can join another town with a new invite link.</div>
                <div className="row">
                  <button className="btn small ghost leave-town" disabled={busy} onClick={leave}>Leave</button>
                  <button className="linkbtn" disabled={busy} onClick={() => setConfirmLeave(false)}>Stay</button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>}
    </div>
    {editingLook && town.me?.look && <div className="look-modal-layer">
      <Sheet label="Your look" aria-modal="true" className="sheet card look-modal" onClose={() => setEditingLook(false)}>
        <Customizer modal initial={town.me.look} saveLabel="Save my look" onCancel={() => setEditingLook(false)} onSave={async look => {
          await updateProfile(town.me!.id, { look });
          onStarted();
          setEditingLook(false);
        }} />
      </Sheet>
    </div>}
    </>
  );
}
