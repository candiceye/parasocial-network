import { useModalStack } from "../ui/useModalStack";
import { CloseButton } from "../ui/CloseButton";
import { useEffect, useMemo, useRef, useState } from "react";
import { SectionTabs } from "../ui/SectionTabs";
import { Pixel, PixelText, headGrid, tileScene } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { DEFAULT_LOOK } from "../pixel/character";
import { dayRow } from "../pixel/icons";
import { activeOn, addHabitToday, renameHabitToday, submitReview, updateProfile, type Habit, type TownData } from "../lib/api";
import { addDays, prettyDay, weekStart } from "../../shared/time";
import { healthOf } from "../../shared/health";
import { statusChip } from "./TownView";
import { sfx } from "../lib/sound";

export function Reveal({ town, onDone }: { town: TownData; onDone: () => void }) {
  const me = town.members.find(m => m.id === town.me!.id)!;
  const ward = town.members.find(m => m.id === me.ward_id)!;
  const self = ward.id === me.id;
  const frame = useFrame();
  const [busy, setBusy] = useState(false);
  // Two pages, so neither is too much at once: who you look after and the ring first, then last week.
  const [page, setPage] = useState<"ring" | "last">("ring");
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
  // First and last place from the ranking decided on Sunday, if there was one.
  const lastWeek = town.board && town.board.week_start === addDays(town.group!.current_week!, -7) ? town.board : null;
  const firsts = lastWeek ? lastWeek.rows.filter(r => r.place === 1) : [];
  const places = lastWeek ? [
    ...firsts.map(row => ({ row, place: "First place", note: lastWeek.crown_ids.includes(row.caretaker_id) ? "Wears a crown today." : "" })),
    ...lastWeek.rows.slice(-1).filter(row => row.place !== 1).map(row => ({ row, place: "Last place", note: lastWeek.dunce_id === row.caretaker_id ? "Wears the dunce cap today." : "" })),
  ] : [];
  async function go() {
    setBusy(true); sfx("tap");
    await updateProfile(me.id, { reveal_seen_week: town.group!.current_week! }).catch(() => {});
    onDone();
  }
  const hasLast = !!lastWeek && places.length > 1;
  const fresh = (
    <p className="note">
      {town.group!.started_on === town.group!.current_week || town.last_ring.length === 0 ? "First week! It's a short one, through Sunday. " : "Everyone starts the week fresh and clean. "}
      {newbies.length > 0 && `${newbies.map(n => n.name).join(" and ")} moved in!`}
    </p>
  );
  return (
    <div key={page} className="screen" style={{ background: "#f6c1c8", zIndex: 8 }}>
      <div className="step">Week of {prettyDay(town.group!.current_week!)}</div>
      {page === "ring" ? <>
        <div className="center"><PixelText text="This week you" /></div>
        <div className="center"><PixelText text={self ? "look after" : "look after"} /></div>
        <div className="center"><PixelText text={self ? "yourself" : ward.name} /></div>
        {ward.look && <div className="center"><Pixel grid={tileScene(ward.look, { health: healthOf(ward), frame, w: 64, h: 54 })} scale={3} label={ward.name} /></div>}
        {order.length > 1 && (
          <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="k">This week's ring</span>
            <div className="row" style={{ flexWrap: "wrap", gap: 4 }}>
              {order.map(m => (
                <span key={m.id} className="row" style={{ gap: 4 }}>
                  {m.look && <Pixel grid={headGrid(m.look, healthOf(m))} scale={2} label={m.name} />}
                  <span style={{ font: "800 12px var(--font)", color: "var(--ink2)" }}>→</span>
                </span>
              ))}
              <span style={{ font: "800 12px var(--font)", color: "var(--ink2)" }}>you</span>
            </div>
          </div>
        )}
        {!hasLast && fresh}
      </> : <>
        <div className="center"><PixelText text="Last week" /></div>
        <div className="card pad reveal-places">
          <span className="k">Caretaker ranking</span>
          {places.map(({ row, place, note }) => (
            <div key={row.caretaker_id} className="row reveal-place">
              <Pixel grid={headGrid(row.look ?? DEFAULT_LOOK, null)} scale={2} label={row.name} />
              <div className="grow"><strong>{place}: {row.name}{row.caretaker_id === me.id ? " (you)" : ""}</strong>
                <div className="sub2">Kept {row.ward_name}'s bars {row.pct}% full.{note ? ` ${note}` : ""}</div></div>
            </div>
          ))}
        </div>
        {fresh}
      </>}
      {/* Pinned to the bottom: a big town's ring is taller than a small phone, and the way in must never be off screen. */}
      <div className="screen-foot">
        {page === "ring" && hasLast
          ? <button className="btn" onClick={() => { sfx("tap"); setPage("last"); }}>Next</button>
          : <button className="btn" disabled={busy} onClick={go}>Let's go</button>}
      </div>
    </div>
  );
}

type Action = "keep" | "change" | "drop";
type HabitPlan = { acts: Record<string, { a: Action; name: string }>; adds: string[] };
const planCount = (plan: HabitPlan) => Object.values(plan.acts).filter(a => a.a !== "drop").length + plan.adds.length;

export function Review({ town, habits, logs, onSaved, onClose, modal = false }: {
  town: TownData; habits: Habit[]; logs: { habit_id: string; day: string }[]; onSaved?: () => void | Promise<void>; onClose: () => void; modal?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useModalStack(root, modal);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLButtonElement>(".review-close")?.focus({ preventScroll: true });
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [modal]);
  const today = town.today, ws = weekStart(today), nextMonday = addDays(ws, 7);
  const current = activeOn(habits, today);
  const [section, setSection] = useState<"This week" | "Next week">("This week");
  const [plan, setPlan] = useState<HabitPlan>(() => ({
    acts: Object.fromEntries(current.map(h => [h.id, { a: h.ends_on === nextMonday ? "drop" : "keep", name: h.name }])),
    adds: habits.filter(h => h.starts_on === nextMonday).map(h => h.name),
  }));
  const confirmed = useRef(plan);
  const pending = useRef(false);
  const [failed, setFailed] = useState<HabitPlan | null>(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const { acts, adds } = plan;
  const kept = planCount(plan);
  const blocked = busy || !!failed;
  const editingAny = editing !== null || adding;
  const [habitSheet, setHabitSheet] = useState<{ id: string; mode: "edit" } | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetErr, setSheetErr] = useState("");
  async function changeNow(id: string, rename: string) {
    if (sheetBusy || blocked) return;
    setSheetBusy(true); setSheetErr("");
    try {
      await renameHabitToday(id, rename);
      const update = (p: HabitPlan): HabitPlan => {
        const acts = { ...p.acts };
        if (acts[id]?.a !== "change") acts[id] = { a: acts[id]?.a ?? "keep", name: rename };
        return { ...p, acts };
      };
      setPlan(update(plan)); confirmed.current = update(confirmed.current);
      sfx("check"); setHabitSheet(null); setEditName("");
      await onSaved?.();
    } catch (e) {
      setSheetErr(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally { setSheetBusy(false); }
  }
  const [addingNow, setAddingNow] = useState(false);
  const [nowName, setNowName] = useState("");
  const [nowBusy, setNowBusy] = useState(false);
  const [nowErr, setNowErr] = useState("");
  async function addNow() {
    const name = nowName.trim().slice(0, 40);
    if (!name || nowBusy || blocked) return;
    setNowBusy(true); setNowErr("");
    try {
      const id = await addHabitToday(name);
      // The new habit carries into next week, so the plan keeps it too.
      const withNew = (p: HabitPlan): HabitPlan => ({ ...p, acts: { ...p.acts, [id]: { a: "keep", name } } });
      setPlan(withNew); confirmed.current = withNew(confirmed.current);
      setAddingNow(false); setNowName(""); sfx("check");
      await onSaved?.();
    } catch (e) {
      setNowErr(e instanceof Error ? e.message : "Could not add this habit. Try again.");
    } finally { setNowBusy(false); }
  }

  async function savePlan(next: HabitPlan) {
    if (pending.current || planCount(next) < 2 || planCount(next) > 5) return;
    pending.current = true;
    setPlan(next); setBusy(true); setErr(""); setFailed(null); setSaved(false);
    setEditing(null); setAdding(false); setNewName("");
    try {
      await submitReview([
        ...Object.entries(next.acts).map(([id, v]) => ({ id, action: v.a, name: v.a === "change" ? v.name : undefined })),
        ...next.adds.map(name => ({ action: "add", name })),
      ]);
      confirmed.current = next;
      setSaved(true); sfx("check");
      // Refresh the surrounding town without closing this editor. A refresh failure
      // does not turn a confirmed database save into a failed edit.
      try { await onSaved?.(); } catch { /* the next normal refresh will catch up */ }
    } catch {
      setFailed(next); setErr("Couldn't save that change. Try again.");
    } finally { pending.current = false; setBusy(false); }
  }
  function beginEdit(id: string, name: string) { sfx("tap"); setEditing(id); setEditName(name); }
  function finishEdit(id: string, original?: string) {
    const name = editName.trim().slice(0, 40);
    if (!name || blocked) return;
    const next = id.startsWith("new")
      ? { ...plan, adds: adds.map((value, i) => id === `new${i}` ? name : value) }
      : { ...plan, acts: { ...acts, [id]: { a: name === original ? "keep" as const : "change" as const, name } } };
    if (JSON.stringify(next) === JSON.stringify(plan)) { setEditing(null); return; }
    void savePlan(next);
  }
  function close() {
    if (pending.current || failed || editing !== null || (adding && !!newName.trim())) return;
    onClose();
  }

  const me = town.members.find(m => m.id === town.me!.id);
  const ward = me?.ward_id ? town.members.find(m => m.id === me.ward_id) : null;
  const myDays = me?.days || [];
  const startIdx = Math.max(0, myDays.findIndex(d => d.day >= (town.group?.started_on || ws)));
  const counted = myDays.slice(startIdx).filter(d => d.day <= today);
  const loggedDays = counted.filter(d => (d.done || 0) > 0).length;
  // Days before a habit started stay blank rather than counting as missed.
  const perHabit = (id: string) => myDays.map(d => d.day > today || d.day < (habits.find(h => h.id === id)?.starts_on ?? "") ? "." : logs.some(l => l.habit_id === id && l.day === d.day) ? "f" : d.day === today ? "t" : "x").join("");

  return (
    <>
    {modal && <div className="scrim" onClick={close} />}
    <div ref={root} className={modal ? "sheet card review-modal" : "screen"}
      style={modal ? undefined : { background: "#f6dba6", zIndex: 8 }}
      role={modal ? "dialog" : undefined} aria-modal={modal || undefined} aria-label={modal ? "Week in review" : undefined}
      onKeyDown={e => {
        if (!modal) return;
        if (e.key === "Escape") { e.stopPropagation(); close(); }
        if (e.key === "Tab") {
          const controls = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")].filter(el => el.offsetParent !== null);
          const first = controls[0], last = controls[controls.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        }
      }}>
      <div className="row"><div className="step grow">Week of {prettyDay(ws)}</div><CloseButton className="review-close" disabled={blocked || editing !== null || (adding && !!newName.trim())} onClick={close} /></div>
      <PixelText text="Week in review" />
      <SectionTabs sections={["This week", "Next week"] as const} selected={section} onSelect={setSection} label="Weekly review sections" />
      {section === "This week" && <>
        {ward && (
          <div className="card row" style={{ padding: "8px 10px", gap: 10, alignItems: "flex-start" }}>
            {ward.look && <Pixel grid={headGrid(ward.look, healthOf(ward))} scale={3} label={ward.name} />}
            <div className="grow">
              <div style={{ font: "800 14px var(--font)" }}>You looked after {ward.id === me?.id ? "yourself" : ward.name}</div>
              <div className="sub2">You logged habits on {loggedDays} of {counted.length} day{counted.length === 1 ? "" : "s"}. {ward.id === me?.id ? "You are" : `${ward.name} is`} {statusChip(ward, true).text.toLowerCase()} right now.</div>
              <div style={{ marginTop: 6 }}><Pixel grid={dayRow(counted.map(d => (d.done || 0) > 0 ? "f" : d.day === today ? "t" : "x").join(""), 6, 2)} scale={2} label="days fed" /></div>
            </div>
          </div>
        )}
        {current.map(h => {
          const v = acts[h.id] ?? { a: "keep" as const, name: h.name };
          return <div key={h.id} className="card habit-week">
            <button type="button" className="habit-week-main" aria-haspopup="dialog" disabled={blocked || editingAny} onClick={() => { sfx("tap"); setEditName(h.name); setSheetErr(""); setHabitSheet({ id: h.id, mode: "edit" }); }}>
              <span className="grow habit-week-name">{h.name}</span>
              <Pixel grid={dayRow(perHabit(h.id), 5, 2)} scale={2} label="this week" />
            </button>
            {v.a === "drop" ? <div className="habit-week-note">Removed starting Monday. <button type="button" className="linkbtn" disabled={blocked || kept >= 5} onClick={() => void savePlan({ ...plan, acts: { ...acts, [h.id]: { a: "keep", name: h.name } } })}>Keep it</button></div>
              : v.a === "change" ? <div className="habit-week-note">Becomes “{v.name}” on Monday.</div> : null}
          </div>;
        })}
        {addingNow ? (
          <form className="card habit-add-now" onSubmit={e => { e.preventDefault(); void addNow(); }}>
            <input className="input" aria-label="New habit" placeholder="New habit" value={nowName} maxLength={40} autoFocus disabled={nowBusy} onChange={e => setNowName(e.target.value)} />
            <div className="row">
              <button className="btn small dark" disabled={nowBusy || !nowName.trim()}>{nowBusy ? "Adding..." : "Add"}</button>
              <button type="button" className="linkbtn" disabled={nowBusy} onClick={() => { setAddingNow(false); setNowName(""); setNowErr(""); }}>Cancel</button>
            </div>
            <div className="sub2">It starts today and stays on next week.</div>
          </form>
        ) : current.length < 5 && kept < 5 && <button className="btn ghost" disabled={blocked} onClick={() => { sfx("tap"); setAddingNow(true); }}>Add a habit</button>}
        {nowErr && <div className="err" role="alert">{nowErr}</div>}
        <button className="btn" onClick={() => setSection("Next week")}>Plan next week</button>
        <p className="habit-week-rule">You can't delete habits mid-week.</p>
      </>}
      {section === "Next week" && <>
        <div className="habit-plan">
          {current.filter(h => acts[h.id].a !== "drop").map(h => {
            const v = acts[h.id], open = editing === h.id;
            return (
              <div key={h.id} className="card habit-plan-row">
                {open ? (
                  <form className="row grow" style={{ gap: 6 }} onSubmit={e => { e.preventDefault(); finishEdit(h.id, h.name); }}>
                    <input className="input grow" aria-label={`New name for ${h.name}`} value={editName} maxLength={40} autoFocus disabled={blocked}
                      onChange={e => setEditName(e.target.value)} />
                    <button className="btn small dark" disabled={blocked || !editName.trim()}>Done</button>
                    <button type="button" className="linkbtn" disabled={blocked} onClick={() => setEditing(null)}>Cancel</button>
                  </form>
                ) : <>
                  <span className="grow habit-plan-name">{v.name}</span>
                      <button className="linkbtn" disabled={blocked || editingAny || kept < 2} onClick={() => beginEdit(h.id, v.name)}>Edit</button>
                      <button className="linkbtn leave-town" disabled={blocked || editingAny || kept <= 2} onClick={() => { void savePlan({ ...plan, acts: { ...acts, [h.id]: { a: "drop", name: h.name } } }); }}>Delete</button>
                </>}
              </div>
            );
          })}
          {adds.map((n, i) => (
            <div key={i} className="card habit-plan-row">
              {editing === `new${i}` ? (
                <form className="row grow" style={{ gap: 6 }} onSubmit={e => { e.preventDefault(); finishEdit(`new${i}`); }}>
                  <input className="input grow" aria-label={`New name for ${n}`} value={editName} maxLength={40} autoFocus disabled={blocked} onChange={e => setEditName(e.target.value)} />
                  <button className="btn small dark" disabled={blocked || !editName.trim()}>Done</button>
                  <button type="button" className="linkbtn" disabled={blocked} onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : <>
                <span className="grow habit-plan-name">{n}</span>
                <button className="linkbtn" disabled={blocked || editingAny || kept < 2} onClick={() => beginEdit(`new${i}`, n)}>Edit</button>
                <button className="linkbtn leave-town" disabled={blocked || editingAny || kept <= 2} onClick={() => { void savePlan({ ...plan, adds: adds.filter((_, k) => k !== i) }); }}>Delete</button>
              </>}
            </div>
          ))}
        </div>
        {adding ? (
          <form className="card row habit-plan-row" onSubmit={e => { e.preventDefault(); const name = newName.trim().slice(0, 40); if (name && !blocked) void savePlan({ ...plan, adds: [...adds, name] }); }}>
            <input className="input grow" aria-label="New habit" placeholder="New habit" value={newName} maxLength={40} autoFocus disabled={blocked} onChange={e => setNewName(e.target.value)} />
            <button className="btn small dark" disabled={blocked || !newName.trim()}>Add</button>
            <button type="button" className="linkbtn" disabled={blocked} onClick={() => { setAdding(false); setNewName(""); }}>Cancel</button>
          </form>
        ) : kept < 5 && <button className="btn ghost" disabled={blocked || editingAny} onClick={() => { sfx("tap"); setAdding(true); }}>Add a habit</button>}
        <div className="sub2">{kept} habits for next week (2 to 5). Changes save automatically and start Monday.</div>
      </>}
      {busy && <div className="sub2" role="status">Saving...</div>}
      {saved && !busy && !failed && !editingAny && <div className="sub2" role="status">Saved for next week.</div>}
      {err && failed && <div className="err" role="alert">
        {err}
        <div className="row">
          <button type="button" className="linkbtn" onClick={() => void savePlan(failed)}>Retry</button>
          <button type="button" className="linkbtn" disabled={planCount(confirmed.current) < 2} onClick={() => void savePlan(confirmed.current)}>Undo change</button>
        </div>
      </div>}
    </div>
    {habitSheet && (() => {
      const h = current.find(x => x.id === habitSheet.id);
      if (!h) return null;
      const closeSheet = () => { if (!sheetBusy) { setHabitSheet(null); setEditName(""); setSheetErr(""); } };
      return <HabitSheet root={root.current} label="Rename habit" onClose={closeSheet}>
        <form className="habit-edit-form" onSubmit={e => {
          e.preventDefault();
          const name = editName.trim().slice(0, 40);
          if (!name) return;
          if (name === h.name) { closeSheet(); return; }
          void changeNow(h.id, name);
        }}>
          <div className="habit-sheet-head"><h2 className="undo-task-title">Rename habit</h2><CloseButton disabled={sheetBusy} onClick={closeSheet} /></div>
          <input className="input" aria-label="Habit name" value={editName} maxLength={40} autoFocus disabled={sheetBusy} onChange={e => setEditName(e.target.value)} />
          {sheetErr && <div className="err" role="alert">{sheetErr}</div>}
          <div className="inventory-actions">
            <button type="button" className="btn ghost" disabled={sheetBusy} onClick={closeSheet}>Cancel</button>
            <button className="btn" disabled={sheetBusy || !editName.trim()}>{sheetBusy ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </HabitSheet>;
    })()}
    </>
  );
}

/** A small centered dialog over the review card. */
function HabitSheet({ root, label, onClose, children }: { root: HTMLElement | null; label: string; onClose: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (root) root.inert = true;
    if (!dialog.current?.contains(document.activeElement)) dialog.current?.querySelector<HTMLElement>("input, .btn:not(:disabled)")?.focus({ preventScroll: true });
    return () => { if (root) root.inert = false; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [root]);
  return <>
    <div className="scrim nested-scrim" onClick={onClose} />
    <div ref={dialog} className="sheet card sheet-mid choice-sheet habit-sheet" role="dialog" aria-modal="true" aria-label={label}
      onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>{children}</div>
  </>;
}
