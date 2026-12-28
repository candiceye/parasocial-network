import { useModalStack } from "../ui/useModalStack";
import { HUD, roundButtonGrid } from "../pixel/hud";
import { CloseButton } from "../ui/CloseButton";
import { undoStorageKey, readPendingUndo, savePendingUndo, clearPendingUndo, type PendingUndo } from "../lib/undo-request";
import { memberTasks } from "../lib/member-tasks";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, Pixel, PixelText, characterScene, headGrid, tileScene } from "../ui/Pixel";
import { SectionTabs } from "../ui/SectionTabs";
import { BillShower } from "../ui/BillShower";
import { HoldTaskButton } from "../ui/HoldTaskButton";
import { CARE } from "./Care";
import { TOMATO } from "../pixel/props";
import { useFrame } from "../ui/useFrame";
import { checkbox, meterGrid, meterPillGrid, CLOTHES_HANGER, TASK_COMPLETE, taskEmpty } from "../pixel/icons";
import { activeOn, myLogs, logHabit, logHabitOn, undoHabit, habitLogVersion, getMemberDay, type Habit, type LogResult, type Member, type MemberDay, type TownData } from "../lib/api";
import { DOW_LONG, DOW_SHORT, daysBetween, isoDow, weekStart, addDays } from "../../shared/time";
import { MAX_METER, healthOf, statusChip as healthChip, type Health } from "../../shared/health";
import { iconFor } from "./HabitsStep";
import { sfx, unlockAudio } from "../lib/sound";
import { currentAvatarBg, currentMemberSheetFills, currentSheetInk, currentSheetShadow, currentSheetSoft } from "../pixel/phase";
import { HOME_ICON } from "../pixel/room";
import { ReactionParticles, useCharacterReactions } from "./TownView";

export function Sheet({ onClose, children, label, ...dialogProps }: React.HTMLAttributes<HTMLDivElement> & { onClose: () => void; children: React.ReactNode; label: string }) {
  const sheet = useRef<HTMLDivElement>(null);
  useModalStack(sheet);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div ref={sheet} className="sheet card" role="dialog" aria-label={label} {...dialogProps}>{children}</div>
    </>
  );
}

/** What each status says about someone else, and about you. */
const SAYS: Record<string, [string, string]> = {
  Pooped: ["pooped", "pooped"], Stinky: ["is stinky", "are stinky"], Starving: ["is starving", "are starving"], Hungry: ["is hungry", "are hungry"],
  Fine: ["is doing fine", "are doing fine"], Shiny: ["is shiny", "are shiny"], Tomatoed: ["got tomatoed", "got tomatoed"],
};

/** Two small labeled meters with three segments each. */
export function Meters({ health, scale = 2, thin = false }: { health: Health; scale?: number; thin?: boolean }) {
  return <div className="meters">
    <div className="meter-row"><span className="sub2">Clean</span><Pixel grid={meterGrid("clean", health.clean, undefined, thin)} scale={scale} label={`Clean ${health.clean} of ${MAX_METER}`} /></div>
    <div className="meter-row"><span className="sub2">Fed</span><Pixel grid={meterGrid("fed", health.fed, undefined, thin)} scale={scale} label={`Fed ${health.fed} of ${MAX_METER}`} /></div>
  </div>;
}

function wardLine(ward: Member, self: boolean) {
  const health = healthOf(ward);
  return { head: health ? `${self ? "You" : ward.name} ${SAYS[healthChip(health).text][self ? 1 : 0]}.` : "Earn for later",
    sub: "Each habit earns 1 BUX. Buy Food or Soap in the shop to care for your ward." };
}

/** Uncheck confirmation. Cancelling never changes the task. */
function UndoSheet({ busy, error, covered, onUndo, onKeep }: { busy: boolean; error?: string; covered?: HTMLElement; onUndo: () => void; onKeep: () => void }) {
  const keep = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useModalStack(dialog);
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    const previous = covered?.querySelector<HTMLElement>('button[aria-expanded="true"]') ?? active;
    const parent = covered ?? previous?.closest<HTMLElement>('[role="dialog"]');
    if (parent) parent.inert = true;
    keep.current?.focus({ preventScroll: true });
    return () => { if (parent) parent.inert = false; previous?.focus({ preventScroll: true }); };
  }, [covered]);
  return (
    <>
      <div className="scrim nested-scrim" onClick={() => { if (!busy) onKeep(); }} />
      <div className="sheet card sheet-mid choice-sheet undo-task-sheet" ref={dialog} role="alertdialog" aria-modal="true" aria-label="Undo this task?"
        onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === "Escape" && !busy) onKeep();
          if (e.key === "Tab") {
            const buttons = [...(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
            if (!buttons.length) { e.preventDefault(); return; }
            const edge = e.shiftKey ? buttons[0] : buttons[buttons.length - 1];
            if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus(); }
          }
        }}>
        <div className="row"><h2 className="undo-task-title grow">Undo this task?</h2><CloseButton disabled={busy} onClick={onKeep} /></div>
        <div className="sub2">Your balance will go down by 1 BUX.</div>
        {error && <div className="err" role="alert">{error}</div>}
        <div className="inventory-actions">
          <button type="button" className="btn ghost" ref={keep} disabled={busy} onClick={onKeep}>Cancel</button>
          <button type="button" className="btn" disabled={busy} onClick={onUndo}>Yes, undo</button>
        </div>
      </div>
    </>
  );
}

export function LogSheet({ town, habits, done, onToggled, onClose }: {
  town: TownData; habits: Habit[]; done: Set<string>; onToggled: () => void; onClose: () => void;
}) {
  const me = town.members.find(m => m.id === town.me!.id);
  const ward = me?.ward_id ? town.members.find(m => m.id === me.ward_id) || null : null;
  const self = ward?.id === me?.id;
  const [busy, setBusy] = useState<string | null>(null);
  const [burst, setBurst] = useState<{ head: string; sub: string } | null>(null);
  const [err, setErr] = useState("");
  const [celebration, setCelebration] = useState({ habit: "", sequence: 0 });
  const [localDone, setLocalDone] = useState(done);
  useEffect(() => setLocalDone(done), [done]);
  const frame = useFrame();

  // Check off with one tap. Undo stays in the checked row's menu and costs 1 BUX.
  const pendingCheck = useRef(false);

  const [asking, setAsking] = useState<{ habit: Habit; id: string; version: string } | null>(null);   // the "Undo this habit?" confirm
  const wardHealth = ward ? healthOf(ward) : null;

  async function check(h: Habit) {
    if (pendingCheck.current || busy || localDone.has(h.id)) return;
    pendingCheck.current = true;
    try { await commit(h); }
    finally { pendingCheck.current = false; }
  }

  async function commit(h: Habit) {
    unlockAudio();
    setBusy(h.id); setErr("");
    setCelebration(last => ({ ...last, habit: "" }));
    const previous = localDone;
    const next = new Set(localDone); next.add(h.id); setLocalDone(next);
    try {
      const r = await logHabit(h.id);
      setBurst(resultLine(r));
      if (r.changed && !r.capped) sfx("cash");
      if (r.changed && !r.capped) setCelebration(last => ({ habit: h.id, sequence: last.sequence + 1 }));
      onToggled();
    } catch (e: any) {
      setLocalDone(previous);
      setErr(e.message);
      onToggled();
    } finally { setBusy(null); }
  }

  const undoKey = (h: Habit) => JSON.stringify(["pn-undo", town.me!.id, town.today, h.id]);
  async function askUndo(h: Habit) {
    setBusy(h.id); setErr("");
    try {
      const pending = sessionStorage.getItem(undoKey(h));
      const request = pending ? JSON.parse(pending) : { id: crypto.randomUUID(), version: await habitLogVersion(h.id, town.today) };
      setAsking({ habit: h, ...request });
    } catch (e: any) { setErr(e.message); onToggled(); }
    finally { setBusy(null); }
  }

  async function undo(request: { habit: Habit; id: string; version: string }) {
    const h = request.habit;
    setBusy(h.id); setErr("");
    try {
      sessionStorage.setItem(undoKey(h), JSON.stringify({ id: request.id, version: request.version }));
      const r = await undoHabit(h.id, town.today, request.id, request.version);
      sessionStorage.removeItem(undoKey(h));
      setAsking(null);
      const next = new Set(localDone); next.delete(h.id); setLocalDone(next);
      setCelebration(last => ({ ...last, habit: "" }));
      if (!r.changed) setBurst({ head: "Already undone.", sub: "Nothing was charged." });
      else {
        sfx("undo");
        const took = r.improved === "fed" ? `Fed went back to ${r.fed} of 3.` : r.improved === "clean" ? `Clean went back to ${r.clean} of 3.` : "";
        const spent = r.dollars_before !== undefined && r.dollars !== undefined ? r.dollars_before - r.dollars : 1;
        setBurst({ head: `Task unchecked · −${spent} BUX`, sub: `${took} Your balance is ${r.dollars} BUX.`.trim() });
      }
      onToggled();
    } catch (e: any) {
      if (/This habit changed|Only (today|the last)/.test(e.message)) sessionStorage.removeItem(undoKey(h));
      setAsking(null); setErr(e.message); onToggled();
    } finally { setBusy(null); }
  }

  function resultLine(r: LogResult): { head: string; sub: string } {
    if (!r.changed) return { head: "Logged.", sub: "Already counted today." };
    if (r.capped) return { head: "Logged.", sub: "You've earned today's max of 5 BUX from habits." };
    return { head: "+1 BUX", sub: "Buy Food or Soap in the shop. Each costs 1 BUX and restores one bar." };
  }

  const line = burst || (ward ? wardLine(ward, !!self) : { head: "Earn for later", sub: "Each habit earns 1 BUX. Buy Food or Soap to care for your ward." });
  return (
    <>
      <Sheet onClose={onClose} label="Log a habit">
        <div className="row"><div className="step grow">{DOW_LONG[isoDow(town.today) - 1]}</div><CloseButton  onClick={onClose} /></div>
        <PixelText text="Today" color={currentSheetInk()} shadow="" />
        <div className="card ward">
          {(ward?.look || town.me?.look) && <Pixel grid={tileScene((ward?.look || town.me!.look)!, { health: wardHealth, frame, w: 50, h: 46 })} scale={2} label="your ward" />}
          <div className="grow"><div className="burst" role="status">{line.head}</div><div className="sub2">{line.sub}</div>{wardHealth && <Meters health={wardHealth} />}</div>
        </div>
        {me?.tomatoed && <div className="sub2">You got tomatoed! {self ? "Use Soap from your sack to wash it off." : `Your caretaker can use Soap to wash it off.`}</div>}
        <div className="habits">
          {habits.map(h => {
            const on = localDone.has(h.id);
            if (on) return (
              <div key={h.id} className={`card hrow on ${celebration.habit === h.id ? "habit-pop" : ""}`} role="group" aria-label={`${h.name}, done`}>
                <Pixel grid={checkbox(true, currentSheetSoft())} scale={3} label="done" />
                <span className="t">{h.name}</span>
                <button type="button" className="hrow-menu" aria-label={`Undo ${h.name}`} aria-haspopup="dialog" disabled={busy !== null}
                  onClick={() => { sfx("tap"); void askUndo(h); }}>
                  <Icon name="dots" color={currentSheetInk()} />
                </button>
              </div>
            );
            return (
              <button key={h.id} type="button" className="card hrow"
                aria-pressed={false} disabled={busy !== null} aria-label={`Check off ${h.name}`}
                onClick={() => void check(h)}>
                <Pixel grid={checkbox(on, currentSheetSoft())} scale={3} label={on ? "done" : "not done"} />
                <span className="t">{h.name}</span>
                <Icon name={iconFor(h.name)} color={currentSheetInk()} />
              </button>
            );
          })}
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn" onClick={() => { sfx("tap"); onClose(); }}>Done</button>
      </Sheet>
      {asking && <UndoSheet busy={busy !== null} onUndo={() => void undo(asking)} onKeep={() => setAsking(null)} />}
      {celebration.habit && <BillShower key={celebration.sequence} />}
    </>
  );
}

function MemberDayDetails({ member, day, today, townId, ownHabits, onChecked }: { townId?: string; member: Member; day: string; today: string; ownHabits?: Habit[]; onChecked?: () => void }) {
  const detailsRef = useRef<HTMLElement>(null);
  const [details, setDetails] = useState<(Omit<MemberDay, "habits"> & { habits: { id?: string; name: string; done: boolean }[] }) | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const pendingCheck = useRef(false);
  const [undoRequest, setUndoRequest] = useState<(PendingUndo & { habit: string; name: string }) | null>(null);
  const [notice, setNotice] = useState("");
  const [celebration, setCelebration] = useState(0);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setDetails(null); setError("");
    const load = ownHabits ? myLogs(day, day).then(logs => {
      const done = new Set(logs.map(l => l.habit_id));
      const habits = activeOn(ownHabits, day).map(h => ({ id: h.id, name: h.name, done: done.has(h.id) }));
      return { member_id: member.id, day, habits, done: habits.filter(h => h.done).length, total: habits.length };
    }) : getMemberDay(member.id, day, townId);
    load.then(data => {
      if (!cancelled) { setDetails(data); }
    }).catch(e => {
      if (!cancelled) setError(e instanceof Error ? e.message : "Could not load this day.");
    });
    return () => { cancelled = true; };
  }, [member, day, townId, retry, ownHabits]);
  async function checkTask(id: string) {
    if (!ownHabits || pendingCheck.current || details?.habits.find(h => h.id === id)?.done) return;
    unlockAudio();
    pendingCheck.current = true; setBusy(id); setError("");
    try {
      const result = day === today ? await logHabit(id) : await logHabitOn(id, day);
      setDetails(d => d ? { ...d, habits: d.habits.map(h => h.id === id ? { ...h, done: true } : h) } : d);
      if (result.changed && !result.capped) { setCelebration(n => n + 1); sfx("cash"); }
      if (result.capped) setNotice(day === today ? "Checked. You've earned today's max of 5 BUX from habits." : "Checked. You'd already earned that day's max of 5 BUX from habits.");
      onChecked?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check off this task. Try again.");
    } finally { pendingCheck.current = false; setBusy(null); }
  }
  async function askUndoTask(habit: string, name: string) {
    if (!ownHabits || pendingCheck.current) return;
    pendingCheck.current = true; setBusy(habit); setError(""); setNotice("");
    try {
      const request = readPendingUndo(undoStorageKey(member.id, day, habit)) ?? { id: crypto.randomUUID(), version: await habitLogVersion(habit, day) };
      setUndoRequest({ ...request, habit, name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this task. Try again.");
    } finally { pendingCheck.current = false; setBusy(null); }
  }
  async function confirmUndoTask() {
    if (!ownHabits || !undoRequest || pendingCheck.current) return;
    const request = undoRequest;
    const key = undoStorageKey(member.id, day, request.habit);
    pendingCheck.current = true; setBusy(request.habit); setError(""); setCelebration(0);
    savePendingUndo(key, request);
    try {
      const result = await undoHabit(request.habit, day, request.id, request.version);
      clearPendingUndo(key); setUndoRequest(null);
      const spent = result.dollars_before !== undefined && result.dollars !== undefined ? result.dollars_before - result.dollars : 1;
      setNotice(result.changed ? `Task unchecked · −${spent} BUX` : "Already unchecked. No BUX charged.");
      if (result.changed) sfx("undo");
      // Re-read rather than applying an old retry receipt to a newer check.
      setRetry(n => n + 1); onChecked?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not undo. Try again.";
      if (/This habit changed|Only (today|the last)/.test(message)) { clearPendingUndo(key); setUndoRequest(null); onChecked?.(); }
      setError(message);
    } finally { pendingCheck.current = false; setBusy(null); }
  }
  const weekday = DOW_LONG[isoDow(day) - 1];
  const modalRoot = detailsRef.current?.closest('.member-sheet')?.parentElement;
  return <section ref={detailsRef} id="member-day-details" className="member-day-details" aria-label={`${member.name}'s habits for ${weekday}`}>
    {notice && <p className="member-task-notice" role="status">{notice}</p>}
    {!details && !error && <p className="sub2" role="status">Loading habits...</p>}
    {error && <><p className="sub2" role="alert">{error}</p><button type="button" className="linkbtn" onClick={() => setRetry(n => n + 1)}>Try again</button></>}
    {details && (details.habits.length ? <ul className="member-day-habits">
      {details.habits.map((habit, index) => {
        const editable = !!ownHabits && !!habit.id;
        const contents = <>
          <span className="member-task-symbol">{habit.done ? <Pixel grid={TASK_COMPLETE} scale={2} label="Completed" /> : <Pixel grid={taskEmpty(currentMemberSheetFills().panel)} scale={2} label="Not done" />}</span>
          <span className="t">{habit.name}</span>
        </>;
        return <li key={habit.id ?? index} className="member-habit-row">
          {editable && !habit.done ? <HoldTaskButton label={habit.name} disabled={busy !== null}
            onComplete={() => { setUndoRequest(null); setNotice(""); void checkTask(habit.id!); }}>
            {contents}
          </HoldTaskButton> : <div className={`card hrow${habit.done ? " on" : ""}`} role="group" aria-label={`${habit.name}, ${habit.done ? "done" : "not done"}`}>
            {contents}
            {editable && <button type="button" className="hrow-menu" disabled={busy !== null} aria-label={`Undo ${habit.name}`} aria-expanded={undoRequest?.habit === habit.id}
              onClick={() => void askUndoTask(habit.id!, habit.name)}><Icon name="dots" color={currentSheetInk()} /></button>}
          </div>}
        </li>;
      })}
    </ul> : <p className="sub2">No habits scheduled for this day.</p>)}
    {undoRequest && modalRoot && createPortal(<UndoSheet busy={busy !== null} error={error} covered={detailsRef.current?.closest<HTMLElement>('.member-sheet') ?? undefined}
      onUndo={() => void confirmUndoTask()} onKeep={() => { if (!pendingCheck.current) { setUndoRequest(null); setError(""); } }} />, modalRoot)}
    {celebration > 0 && <BillShower key={celebration} />}
  </section>;
}

export function MemberSheet({ town, member, habits, onChecked, onClose, onMemberChange, onEditLook, onCare, onTomato, onHome, covered = false }: { /** Go inside this person's home. */ onHome?: () => void; onTomato?: () => void; onCare?: (item: "food" | "soap") => void; covered?: boolean; onEditLook?: () => void; habits?: Habit[]; onChecked?: () => void; town: TownData; member: Member; onLog: () => void; onClose: () => void; onMemberChange: (id: string) => void }) {
  const started = !!town.group?.current_week;
  const frame = useFrame();
  const { reactions, reactTo } = useCharacterReactions();
  const { caretaker, isYourWard } = memberTasks(town, member);
  const isMe = member.id === town.me?.id;
  const taskOwner = caretaker ?? (isMe ? member : null);
  const health = healthOf(member);
  const [selected, setSelected] = useState<{ memberId: string; day: string } | null>(null);
  useEffect(() => { setSelected(null); }, [member.id, caretaker?.id, town.today]);
  const selectedDay = selected?.memberId === member.id && selected.day >= town.week_start && selected.day <= town.today ? selected.day : town.today;
  function selectTaskDay(day: string) { setSelected({ memberId: member.id, day }); }
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  function changeMember(direction: number) {
    if (town.members.length < 2) return;
    const ordered = [...town.members].sort((a, b) => a.slot - b.slot);
    const index = ordered.findIndex(m => m.id === member.id);
    onMemberChange(ordered[(index + direction + ordered.length) % ordered.length].id);
  }
  function finishSwipe(e: React.PointerEvent) {
    const point = start.current;
    if (!point || e.pointerId !== point.id) return;
    start.current = null;
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) suppressClick.current = true;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.5 || town.members.length < 2) return;
    changeMember(dx < 0 ? 1 : -1);
  }

  return (
    <Sheet className="sheet card member-sheet" onClose={onClose} label={`${member.name}'s building`} inert={covered} aria-hidden={covered || undefined} style={{ touchAction: "pan-y pinch-zoom" }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        suppressClick.current = false;
        // Tapping the task menu must not be captured or cancelled as a resident swipe.
        if ((e.target as Element).closest(".hrow-menu")) { start.current = null; return; }
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        (e.target as Element).setPointerCapture(e.pointerId);
      }}
      onPointerUp={finishSwipe}
      onPointerCancel={e => { if (start.current?.id === e.pointerId) start.current = null; }}
      onLostPointerCapture={e => { if (start.current?.id === e.pointerId) start.current = null; }}
      onClickCapture={e => {
        if (suppressClick.current && e.detail > 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}>
      <div className="member-care-shortcuts" role="group" aria-label="Character actions">
        {onHome && <button type="button" className="pixbtn member-care-shortcut" aria-label={isMe ? "Go inside your home" : `Go inside ${member.name}'s home`} onPointerDown={e => e.stopPropagation()} onClick={onHome}><Pixel grid={roundButtonGrid(HOME_ICON, HUD[document.documentElement.dataset.phase as keyof typeof HUD] ?? HUD.day)} scale={2} /></button>}
        {isMe && onEditLook && <button type="button" className="pixbtn member-care-shortcut" aria-label="Edit avatar" onPointerDown={e => e.stopPropagation()} onClick={onEditLook}><Pixel grid={roundButtonGrid(CLOTHES_HANGER, HUD[document.documentElement.dataset.phase as keyof typeof HUD] ?? HUD.day)} scale={2} /></button>}
        {isYourWard && onCare && (["food", "soap"] as const).map(item => <button key={item} type="button" className="pixbtn member-care-shortcut" disabled={(town.me?.[item] ?? 0) < 1}
          aria-label={`Use ${CARE[item].name}, ${town.me?.[item] ?? 0} in your sack`} aria-haspopup="dialog"
          onPointerDown={e => e.stopPropagation()} onClick={() => onCare(item)}><Pixel grid={roundButtonGrid(CARE[item].art, HUD[document.documentElement.dataset.phase as keyof typeof HUD] ?? HUD.day)} scale={2} /></button>)}
        {!isYourWard && caretaker && onTomato && <button type="button" className="pixbtn member-care-shortcut" data-dim={member.tomatoed || (town.me?.tomatoes ?? 0) < 1 || undefined}
          aria-label={`Throw a tomato at ${member.name}`} aria-haspopup="dialog" onPointerDown={e => e.stopPropagation()} onClick={onTomato}><Pixel grid={roundButtonGrid(TOMATO, HUD[document.documentElement.dataset.phase as keyof typeof HUD] ?? HUD.day)} scale={2} /></button>}
      </div>
      <CloseButton type="button" className="member-close" aria-label="Close" onClick={onClose} />
      <div className="member-scroll" key={member.id}>
      {member.look && <button type="button" className="reaction-avatar" aria-label={`React with ${member.name}`} onClick={() => reactTo(member)}>
        <Pixel grid={characterScene(member.look, { health, frame, w: 58, cx: 29, garden: true, night: document.documentElement.dataset.phase === "night", shadow: currentSheetShadow() })} scale={4} label={member.name} />
        <ReactionParticles reactions={reactions.filter(r => r.memberId === member.id)} />
      </button>}
      <div className="member-person-heading">
      {town.members.length > 1 && <>
        <button type="button" className="member-person-nav previous" aria-label="Previous person" onClick={() => changeMember(-1)}><Icon name="chevronLeft" scale={2} color={document.documentElement.dataset.phase === "night" ? "#b7cce0" : "#536c82"} /></button>
        <button type="button" className="member-person-nav next" aria-label="Next person" onClick={() => changeMember(1)}><Icon name="chevronRight" scale={2} color={document.documentElement.dataset.phase === "night" ? "#b7cce0" : "#536c82"} /></button>
      </>}
      <div className="hd member-hd">
        <div className="grow">
          <div className="k member-ward-label">{isYourWard ? "Your Ward" : caretaker ? `${caretaker.name}'s Ward` : "Waiting"}</div>
          <div className="nm">{member.name}{isMe ? " (you)" : ""}</div>
        </div>
      </div>
      </div>
      {health && <div className="member-meters">
        {(["clean", "fed"] as const).map(kind => {
          const labels = kind === "clean" ? ["Filthy", "Stinky", "Fine", "Clean"] : ["Starving", "Hungry", "Fine", "Full"];
          const value = health[kind];
          return <div className="member-meter-row" key={kind}>
            <span className="sub2">{kind === "clean" ? "Clean" : "Fed"}</span>
            <Pixel grid={meterPillGrid(kind, value, { empty: currentMemberSheetFills().panel, emptyEdge: currentMemberSheetFills().panel })} scale={2} label={`${kind === "clean" ? "Clean" : "Fed"}: ${value} of ${MAX_METER}, ${labels[value]}`} />
            <span className="member-meter-description" data-tone={value === 3 ? "good" : value === 2 ? "okay" : "low"}>{labels[value]}</span>
          </div>;
        })}
      </div>}
      {!member.in_ring && started && <div className="sub">At the bus stop. {isMe ? "You move" : "Moves"} in on Monday.</div>}
      {taskOwner && <>
        <div id="member-day-picker" className="member-day-picker" role="group" aria-label="Choose a day">
          {Array.from({ length: 7 }, (_, index) => { const day = addDays(town.week_start, index); return <button type="button" key={day} data-past={day < town.today ? "true" : undefined} disabled={day > town.today} aria-label={DOW_LONG[index]} aria-current={day === town.today ? "date" : undefined} aria-pressed={day === selectedDay} onClick={() => selectTaskDay(day)}>{DOW_SHORT[index][0]}</button>; })}
        </div>
        <section className="member-tasks" aria-label={taskOwner.id === town.me?.id ? "Your habits" : `${taskOwner.name}'s habits`}>
          <div className="member-tasks-label">{taskOwner.id === town.me?.id ? "Your habits" : `${taskOwner.name}'s habits`}</div>
          <MemberDayDetails townId={town.group?.id} key={`${member.id}:${taskOwner.id}:${selectedDay}`} member={taskOwner} day={selectedDay} today={town.today} ownHabits={taskOwner.id === town.me?.id ? habits : undefined} onChecked={onChecked} />
        </section>
      </>}
      </div>
      <button type="button" className="btn member-done" onClick={onClose}>Done</button>
    </Sheet>
  );
}

export function BusStopSheet({ town, onPractice, onClose }: { town: TownData; onPractice: () => void; onClose: () => void }) {
  const frame = useFrame();
  const [section, setSection] = useState<"Arrival" | "Town">("Arrival");
  const nextMonday = addDays(weekStart(town.today), 7);
  const days = daysBetween(town.today, nextMonday);
  const inTown = town.members.filter(m => m.in_ring && m.look);
  const me = town.me!;
  const scene = useMemo(() => me.look ? tileScene(me.look, { health: null, frame, w: 60, h: 50 }) : null, [me.look, frame]);
  return (
    <Sheet onClose={onClose} label="Bus stop">
      <div className="row"><div className="step grow">Bus stop</div><CloseButton  onClick={onClose} /></div>
      {inTown.length > 0 && <SectionTabs sections={["Arrival", "Town"] as const} selected={section} onSelect={setSection} label="Bus stop sections" />}
      {section === "Arrival" && <>
        {scene && <div className="center bus-art"><Pixel grid={scene} scale={3} label="you at the bus stop" /></div>}
        <PixelText text="Next bus: Monday" />
        <p className="sub">New people move in at the start of each week so this week stays fair. Your building is going up on the empty lot.</p>
        <div className="card row" style={{ padding: "8px 12px", gap: 12 }}><span className="big">{days}</span><span className="sub2">day{days === 1 ? "" : "s"} until you get someone to look after</span></div>
      </>}
      {section === "Town" && (
        <div className="card pad"><div className="k" style={{ marginBottom: 6 }}>Already in town</div>
          <div className="heads">{inTown.map(m => <div className="head" key={m.id}><Pixel grid={headGrid(m.look!, healthOf(m), currentAvatarBg())} scale={2} label={m.name} /><span>{m.name}</span></div>)}</div></div>
      )}
      <p className="note">Until then, check habits to earn BUX. Keep Food and Soap in your sack for your first ward.</p>
      <button className="btn" onClick={onPractice}>Practice today</button>
    </Sheet>
  );
}
