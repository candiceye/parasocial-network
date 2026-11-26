import { useEffect, useMemo, useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { Pixel, PixelText, headGrid, moodFromBars, tileScene } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { dayRow } from "../pixel/icons";
import { activeOn, submitReview, updateProfile, type Habit, type TownData } from "../lib/api";
import { addDays, prettyDay, weekStart } from "../../shared/time";
import { simulate } from "../../shared/bars";
import { sfx } from "../lib/sound";
import { DOW_LONG } from "../../shared/time";

export function Reveal({ town, onDone }: { town: TownData; onDone: () => void }) {
  const me = town.members.find(m => m.id === town.me!.id)!;
  const ward = town.members.find(m => m.id === me.ward_id)!;
  const self = ward.id === me.id;
  const frame = useFrame();
  const [busy, setBusy] = useState(false);
  useEffect(() => { const t = setTimeout(() => sfx("fanfare"), 300); return () => clearTimeout(t); }, []);
  // ring order starting from me
  const order = useMemo(() => {
    const out = [me]; let cur = me;
    for (let k = 0; k < town.members.length; k++) {
      const nx = town.members.find(m => m.id === cur.ward_id);
      if (!nx || nx.id === me.id) break;
      out.push(nx); cur = nx;
    }
    return out;
  }, [town, me]);
  const lastIds = new Set(town.last_ring.map(r => r.caretaker_id));
  const newbies = town.last_ring.length ? town.members.filter(m => m.in_ring && !lastIds.has(m.id)) : [];
  async function go() {
    setBusy(true); sfx("tap");
    await updateProfile(me.id, { reveal_seen_week: town.group!.current_week! }).catch(() => {});
    onDone();
  }
  return (
    <div className="screen" style={{ background: "#f6c1c8", zIndex: 8 }}>
      <div className="step">Week of {prettyDay(town.group!.current_week!)}</div>
      <div className="center"><PixelText text="This week you" /></div>
      <div className="center"><PixelText text={self ? "look after" : "look after"} /></div>
      <div className="center"><PixelText text={self ? "yourself" : ward.name} /></div>
      {ward.look && <div className="center"><Pixel grid={tileScene(ward.look, { mood: moodFromBars(ward.bars), tomatoed: ward.tomatoed, frame, hearts: true, w: 64, h: 54 })} scale={3} label={ward.name} /></div>}
      {order.length > 1 && (
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="k">This week's ring</span>
          <div className="row" style={{ flexWrap: "wrap", gap: 4 }}>
            {order.map(m => (
              <span key={m.id} className="row" style={{ gap: 4 }}>
                {m.look && <Pixel grid={headGrid(m.look, m)} scale={2} label={m.name} />}
                <span style={{ font: "800 13px var(--font)", color: "var(--ink2)" }}>→</span>
              </span>
            ))}
            <span style={{ font: "800 12px var(--font)", color: "var(--ink2)" }}>you</span>
          </div>
        </div>
      )}
      <p className="note">
        {town.group!.started_on === town.group!.current_week || town.last_ring.length === 0 ? "First week! It's a short one, through Sunday. " : "Everyone starts the week fresh and clean. "}
        {newbies.length > 0 && `${newbies.map(n => n.name).join(" and ")} moved in!`}
      </p>
      <div style={{ marginTop: "auto" }} />
      <button className="btn" disabled={busy} onClick={go}>Let's go</button>
    </div>
  );
}

type Action = "keep" | "change" | "drop";

export function Review({ town, habits, logs, onDone, onClose }: {
  town: TownData; habits: Habit[]; logs: { habit_id: string; day: string }[]; onDone: () => void; onClose: () => void;
}) {
  const today = town.today, ws = weekStart(today), nextMonday = addDays(ws, 7);
  const current = activeOn(habits, today);
  const [section, setSection] = useState<"This week" | "Next week">("This week");
  const [selected, setSelected] = useState(current[0]?.id);
  const alreadyPlanned = habits.some(h => h.starts_on === nextMonday) || habits.some(h => h.ends_on === nextMonday);
  const [acts, setActs] = useState<Record<string, { a: Action; name: string }>>(() => Object.fromEntries(current.map(h => [h.id, {
    a: (h.ends_on === nextMonday ? "drop" : "keep") as Action, name: h.name,
  }])));
  const [adds, setAdds] = useState<string[]>(() => habits.filter(h => h.starts_on === nextMonday).map(h => h.name).filter(n => !current.some(c => c.name === n)));
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const kept = Object.values(acts).filter(a => a.a !== "drop").length + adds.length;

  const me = town.members.find(m => m.id === town.me!.id);
  const ward = me?.ward_id ? town.members.find(m => m.id === me.ward_id) : null;
  const myDays = me?.days || [];
  const startIdx = Math.max(0, myDays.findIndex(d => d.day >= (town.group?.started_on || ws)));
  const counted = myDays.slice(startIdx).filter(d => d.day <= today);
  const fed = counted.filter(d => (d.done || 0) > 0).length;
  // which days did the ward get a new bar? (simulate from my counts)
  const counts = counted.map(d => d.done || 0);
  // days that started with at least one bar on the ward
  const stinkyDays = counted.filter((_, i) => i > 0 && simulate(counts.slice(0, i), i).bars > 0).map(d => d.day);
  const perHabit = (id: string) => myDays.map(d => d.day > today ? "." : logs.some(l => l.habit_id === id && l.day === d.day) ? "f" : d.day === today ? "t" : "x").join("");

  async function save() {
    setBusy(true); setErr("");
    try {
      const items = [
        ...Object.entries(acts).map(([id, v]) => ({ id, action: v.a, name: v.a === "change" ? v.name : undefined })),
        ...adds.map(name => ({ action: "add", name })),
      ];
      await submitReview(items); sfx("check"); onDone();
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  const dayName = (d: string) => DOW_LONG[(new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7];
  return (
    <div className="screen" style={{ background: "#f6dba6", zIndex: 8 }}>
      <div className="row"><div className="step grow">Week of {prettyDay(ws)}</div><button className="x" onClick={onClose}>Close</button></div>
      <PixelText text="Week in review" />
      <SectionTabs sections={["This week", "Next week"] as const} selected={section} onSelect={setSection} label="Weekly review sections" />
      {section === "This week" && <>
        {ward && (
          <div className="card row" style={{ padding: "8px 10px", gap: 10, alignItems: "flex-start" }}>
            {ward.look && <Pixel grid={headGrid(ward.look, ward)} scale={3} label={ward.name} />}
            <div className="grow">
              <div style={{ font: "800 14px var(--font)" }}>You looked after {ward.id === me?.id ? "yourself" : ward.name}</div>
              <div className="sub2">Fed {fed} of {counted.length} day{counted.length === 1 ? "" : "s"}.{stinkyDays.length ? ` Stinky on ${stinkyDays.map(dayName).join(", ")}.` : " Never stinky."}</div>
              <div style={{ marginTop: 6 }}><Pixel grid={dayRow(counted.map(d => (d.done || 0) > 0 ? "f" : d.day === today ? "t" : "x").join(""), 6, 2)} scale={2} label="days fed" /></div>
            </div>
          </div>
        )}
        {current.map(h => <div className="card pad row" key={h.id}><strong className="grow">{h.name}</strong><Pixel grid={dayRow(perHabit(h.id), 5, 2)} scale={2} label="this week" /></div>)}
        <button className="btn" onClick={() => setSection("Next week")}>Plan next week</button>
      </>}
      {section === "Next week" && <>
        {current.length > 0 && <div className="field"><label htmlFor="review-habit">Edit a current habit</label>
          <select className="input" id="review-habit" value={selected} onChange={e => setSelected(e.target.value)}>
            {current.map(h => <option key={h.id} value={h.id}>{h.name} ({acts[h.id].a})</option>)}
          </select>
        </div>}
        {alreadyPlanned && <div className="sub2">You already locked in. Saving again replaces it.</div>}
        {current.filter(h => h.id === selected).map(h => {
          const v = acts[h.id];
          return (
            <div key={h.id} className="card" style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 7 }}>
              <div className="seg">{(["keep", "change", "drop"] as Action[]).map(a => (
                <button key={a} className={v.a === a ? "on" : ""} onClick={() => { sfx("tap"); setActs({ ...acts, [h.id]: { ...v, a } }); }}>{a}</button>
              ))}</div>
              {v.a === "change" && <input className="input" value={v.name} maxLength={40} onChange={e => setActs({ ...acts, [h.id]: { ...v, name: e.target.value } })} />}
            </div>
          );
        })}
        {adds.map((n, i) => (
          <div key={n + i} className="card row" style={{ padding: "8px 10px" }}><span className="grow" style={{ font: "700 13.5px var(--font)" }}>{n}</span><span className="tag">New</span>
            <button className="linkbtn" onClick={() => setAdds(adds.filter((_, k) => k !== i))}>Remove</button></div>
        ))}
        {kept < 3 && (
          <form className="card row" style={{ padding: "6px 8px" }} onSubmit={e => { e.preventDefault(); const n = newName.trim(); if (n) { setAdds([...adds, n.slice(0, 40)]); setNewName(""); sfx("tap"); } }}>
            <input className="input grow" style={{ border: "none", padding: "8px 4px" }} placeholder="Add a habit" value={newName} maxLength={40} onChange={e => setNewName(e.target.value)} />
            <button className="btn small dark" disabled={!newName.trim()}>Add</button>
          </form>
        )}
        <div className="sub2">{kept} of 3 for next week. Changes start Monday.</div>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy || kept < 1 || kept > 3} onClick={save}>Lock in for next week</button>
      </>}
      <button className="linkbtn" onClick={onClose}>Keep everything as is</button>
    </div>
  );
}
