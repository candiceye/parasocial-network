import { useState } from "react";
import { Icon, PixelText } from "../ui/Pixel";
import { setInitialHabits } from "../lib/api";
import { sfx } from "../lib/sound";

export const SUGGESTIONS: [string, string][] = [
  ["walk", "Move 20 min"], ["run", "Walk outside"], ["yoga", "Stretch 10 min"], ["lift", "Lift"],
  ["book", "Read 10 pages"], ["pen", "Journal"], ["drop", "Drink water"], ["moon", "Bed by 11"],
];
export const iconFor = (name: string) => SUGGESTIONS.find(s => s[1] === name)?.[0] || "star";

export function HabitsStep({ initial, onDone }: { initial: string[]; onDone: () => void }) {
  const [picked, setPicked] = useState<string[]>(initial);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const toggle = (n: string) => {
    sfx("tap");
    setPicked(p => p.includes(n) ? p.filter(x => x !== n) : p.length >= 3 ? p : [...p, n]);
  };
  const add = () => {
    const n = own.trim().slice(0, 40);
    if (!n || picked.includes(n) || picked.length >= 3) return;
    sfx("tap"); setPicked([...picked, n]); setOwn("");
  };
  async function save() {
    setBusy(true); setErr("");
    try { await setInitialHabits(picked); sfx("check"); onDone(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="screen follow-time">
      <div className="step">Step 2 of 3</div>
      <PixelText text="Daily habits" />
      <p className="sub">Pick 1 to 3 things you'll do every day. Doing any one of them keeps your friend clean and fed. Everyone in your town can see your habit names and daily progress.</p>
      <div className="chips">
        {SUGGESTIONS.map(([ic, t]) => (
          <button key={t} className={`chip2 ${picked.includes(t) ? "on" : ""}`} onClick={() => toggle(t)}><Icon name={ic} />{t}</button>
        ))}
      </div>
      <form className="card row" style={{ padding: "6px 8px" }} onSubmit={e => { e.preventDefault(); add(); }}>
        <Icon name="plus" />
        <input className="input grow" style={{ border: "none", padding: "8px 4px" }} placeholder="Write your own" value={own} maxLength={40} onChange={e => setOwn(e.target.value)} />
        <button className="btn small dark" disabled={!own.trim() || picked.length >= 3}>Add</button>
      </form>
      <div className="k">Your habits · {picked.length} of 3</div>
      <div className="choice">
        {picked.length === 0 && <span className="sub2">Nothing yet.</span>}
        {picked.map(p => <button key={p} className="tag" onClick={() => toggle(p)} aria-label={`Remove ${p}`}>{p} ×</button>)}
      </div>
      {err && <div className="err">{err}</div>}
      <button className="btn" style={{ marginTop: "auto" }} disabled={busy || picked.length === 0} onClick={save}>Next: make your character</button>
    </div>
  );
}
