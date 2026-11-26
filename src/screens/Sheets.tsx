import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Pixel, PixelText, headGrid, moodFromBars, tileScene } from "../ui/Pixel";
import { SectionTabs } from "../ui/SectionTabs";
import { BillShower } from "../ui/BillShower";
import { useFrame } from "../ui/useFrame";
import { checkbox, healthHearts, DOLLAR_BILL } from "../pixel/icons";
import { logHabit, type Habit, type Member, type TownData } from "../lib/api";
import { DOW_LONG, DOW_SHORT, daysBetween, isoDow, weekStart, addDays } from "../../shared/time";
import { moodFor } from "../../shared/bars";
import { objectRef } from "../../shared/copy";
import { iconFor } from "./HabitsStep";
import { sfx } from "../lib/sound";
import { currentAvatarBg, currentSheetInk, currentSheetSoft } from "../pixel/phase";
import { ReactionParticles, statusChip, useCharacterReactions } from "./TownView";

export function Sheet({ onClose, children, label, ...dialogProps }: React.HTMLAttributes<HTMLDivElement> & { onClose: () => void; children: React.ReactNode; label: string }) {
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet card" role="dialog" aria-label={label} {...dialogProps}>{children}</div>
    </>
  );
}

function wardLine(ward: Member) {
  if (ward.tomatoed) return { head: `${ward.name} got tomatoed.`, sub: "Only their own habit washes it off." };
  const o = objectRef(ward.name, ward.pronouns);
  const mood = moodFor(ward.bars);
  if (mood === "fresh") return { head: `${ward.name} is fresh.`, sub: `Any habit today keeps ${o} that way. Extra ones earn you 1 BUX.` };
  if (mood === "stinky") return { head: `${ward.name} is stinky.`, sub: `Log a habit to clean ${o} up.` };
  if (mood === "hungry") return { head: `${ward.name} is stinky and hungry.`, sub: `Each habit clears one bar. Two to go.` };
  return { head: `${ward.name} pooped.`, sub: `Each habit clears one bar. Three to go.` };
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
  const frame = useFrame();
  const wardName = self ? "You" : ward?.name || "";

  // A habit is checked off by holding it, and once it's done it stays done (no undo).
  const HOLD_MS = 700;
  const [holding, setHolding] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const holdTimer = useRef<number | undefined>(undefined);
  const holdFired = useRef(false);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  function startHold(h: Habit) {
    if (busy || localDone.has(h.id)) return;
    setHint(""); holdFired.current = false;
    window.clearTimeout(holdTimer.current);
    setHolding(h.id);
    holdTimer.current = window.setTimeout(() => {
      holdFired.current = true; setHolding(null);
      try { navigator.vibrate?.(12); } catch { /* not supported */ }
      void check(h);
    }, HOLD_MS);
  }
  function cancelHold() { window.clearTimeout(holdTimer.current); setHolding(null); }

  async function check(h: Habit) {
    if (busy || localDone.has(h.id)) return;
    setBusy(h.id); setErr("");
    setCelebration(last => ({ ...last, habit: "" }));
    const next = new Set(localDone); next.add(h.id); setLocalDone(next);
    const on = true;
    try {
      const r = await logHabit(h.id, true);
      if (!r.ward) { sfx("check"); setBurst({ head: "Nice. That counts as practice.", sub: "You'll get someone to look after on Monday." }); }
      else if ((r.bars ?? 0) < (r.bars_before ?? 0)) {
        sfx("check"); setTimeout(() => sfx("sparkle"), 260);
        setBurst(r.bars === 0
          ? { head: `${wardName} ${self ? "are" : "is"} fresh again!`, sub: self ? "All clean." : `${ward!.name} got a bath and dinner.` }
          : { head: `${wardName} got cleaned up a bit.`, sub: `${r.bars} bar${r.bars === 1 ? "" : "s"} left. Every habit clears one.` });
      } else if ((r.dollars ?? 0) > (r.dollars_before ?? 0)) {
        sfx("check"); setTimeout(() => sfx("coin"), 260);
        setBurst({ head: "+1 BUX", sub: `${wardName} ${self ? "were" : "was"} already fresh, so you earned 1 BUX.` });
      } else { sfx("check"); setBurst({ head: "Logged.", sub: "Already counted today." }); }
      if (on && r.changed) setCelebration(last => ({ habit: h.id, sequence: last.sequence + 1 }));
      onToggled();
    } catch (e: any) {
      setErr(e.message); setLocalDone(localDone);
    } finally { setBusy(null); }
  }

  const line = ward ? (burst || wardLine(self && !ward.tomatoed ? { ...ward, name: "You" } : ward)) : burst || { head: "Practice round", sub: "Log your habits. It won't affect anyone until Monday." };
  const mood = ward ? moodFromBars(ward.bars) : "fresh";
  return (
    <>
      <Sheet onClose={onClose} label="Log a habit">
        <div className="row"><div className="step grow">{DOW_LONG[isoDow(town.today) - 1]}</div><button className="x" onClick={onClose}>Close</button></div>
        <PixelText text="Today" />
        <div className="card ward">
          {(ward?.look || town.me?.look) && <Pixel grid={tileScene((ward?.look || town.me!.look)!, { mood, tomatoed: (ward ?? me)?.tomatoed, frame, w: 50, h: 46, hearts: mood === "fresh" })} scale={2} label="your ward" />}
          <div className="grow"><div className="burst" role="status">{line.head}</div><div className="sub2">{line.sub}</div></div>
        </div>
        {me?.tomatoed && <div className="sub2">You got tomatoed! Log one of your own habits to wash it off.</div>}
        <div className="habits">
          {habits.map(h => {
            const on = localDone.has(h.id);
            return (
              <button key={h.id} type="button" className={`card hrow ${on ? "on" : ""} ${holding === h.id ? "holding" : ""} ${celebration.habit === h.id ? "habit-pop" : ""}`}
                aria-pressed={on} aria-disabled={on || busy !== null} aria-label={on ? `${h.name}, done` : `Hold to check off ${h.name}`}
                onPointerDown={e => { if (e.pointerType === "mouse" && e.button !== 0) return; startHold(h); }}
                onPointerUp={cancelHold} onPointerLeave={cancelHold} onPointerCancel={cancelHold}
                onKeyDown={e => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); startHold(h); } }}
                onKeyUp={e => { if (e.key === " " || e.key === "Enter") cancelHold(); }}
                onContextMenu={e => e.preventDefault()}
                onClick={e => {
                  if (e.detail === 0) return;                          // keyboard presses are handled above
                  if (holdFired.current) { holdFired.current = false; return; }
                  if (!on) setHint("Hold it to check it off.");
                }}>
                <span className="hold-fill" aria-hidden="true" />
                <Pixel grid={checkbox(on, currentSheetSoft())} scale={3} label={on ? "done" : "not done"} />
                <span className="t">{h.name}</span>
                <Icon name={iconFor(h.name)} color={currentSheetInk()} />
              </button>
            );
          })}
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        <p className="note" role="status">{hint || "Hold a habit to check it off. Once it's done, it can't be undone."}</p>
        <button className="btn" onClick={() => { sfx("tap"); onClose(); }}>Done</button>
      </Sheet>
      {celebration.habit && <BillShower key={celebration.sequence} />}
    </>
  );
}

export function MemberSheet({ town, member, onClose, onMemberChange, onLog }: { town: TownData; member: Member; onLog: () => void; onClose: () => void; onMemberChange: (id: string) => void }) {
  const started = !!town.group?.current_week;
  const frame = useFrame();
  const { reactions, reactTo } = useCharacterReactions();
  const chip = statusChip(member, started);
  const caretaker = member.caretaker_id ? town.members.find(m => m.id === member.caretaker_id) : null;
  const ward = member.ward_id ? town.members.find(m => m.id === member.ward_id) : null;
  const isYourWard = town.members.find(m => m.id === town.me?.id)?.ward_id === member.id;
  const isMe = member.id === town.me?.id;
  const nameOf = (m?: Member | null) => !m ? "" : m.id === town.me?.id ? "you" : m.name;
  const mood = member.in_ring ? moodFromBars(member.bars) : "fresh";
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  function finishSwipe(e: React.PointerEvent) {
    const point = start.current;
    if (!point || e.pointerId !== point.id) return;
    start.current = null;
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) suppressClick.current = true;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.5 || town.members.length < 2) return;
    const ordered = [...town.members].sort((a, b) => a.slot - b.slot);
    const index = ordered.findIndex(m => m.id === member.id);
    onMemberChange(ordered[(index + (dx < 0 ? 1 : -1) + ordered.length) % ordered.length].id);
  }

  return (
    <Sheet className="sheet card member-sheet" onClose={onClose} label={`${member.name}'s building`} style={{ touchAction: "pan-y pinch-zoom" }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        suppressClick.current = false;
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
      <div className="k member-ward-label">{isYourWard ? "YOUR WARD" : "NOT YOUR WARD"}</div>
      <div className="hd">
        {member.look && <button type="button" className="reaction-avatar" aria-label={`React with ${member.name}`} onClick={() => reactTo(member)}>
          <Pixel grid={tileScene(member.look, { mood, tomatoed: member.tomatoed, frame, w: 50, h: 46 })} scale={2} label={member.name} />
          <ReactionParticles reactions={reactions.filter(r => r.memberId === member.id)} />
        </button>}
        <div className="grow">
          <div className="nm">{member.name}{isMe ? " (you)" : ""}</div>
          <div className="row" style={{ flexWrap: "wrap" }}>{chip.cls !== "ok" && <span className={`st ${chip.cls}`}>{chip.text}</span>}{member.in_ring && <Pixel grid={healthHearts(member.bars)} scale={2} label={`${3 - member.bars} of 3 health hearts`} />}</div>
        </div>
        <button type="button" className="iconbtn member-close" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
      </div>
      {member.in_ring ? (
        <dl className="member-links">
          <div><dt>Looked after by</dt><dd>{caretaker?.id === member.id ? (isMe ? "Yourself" : "Themself") : nameOf(caretaker)}</dd></div>
          <div><dt>Looks after</dt><dd>{ward?.id === member.id ? (isMe ? "Yourself" : "Themself") : nameOf(ward)}</dd></div>
        </dl>
      ) : started ? (
        <div className="sub">At the bus stop. {isMe ? "You move" : "Moves"} in on Monday.</div>
      ) : null}
      <div className="k">{isMe ? "Your" : `${member.name}'s`} habits this week</div>
      {!!member.habit_names?.length && <ul className="member-habit-names">{member.habit_names.map((name, i) => <li key={i}>{name}</li>)}</ul>}
      <div className="habit-week">
        {member.days.map(d => {
          const today = d.day === town.today;
          const weekday = isoDow(d.day) - 1;
          const available = d.day <= town.today && d.done !== null && d.total > 0;
          const count = available ? `${d.done} of ${d.total} habits logged` : d.day > town.today ? "Upcoming" : "No habits scheduled";
          return (
            <div key={d.day} className={`habit-day${today ? " today" : ""}${available && d.done === d.total ? " complete" : ""}`}
              role="img" aria-label={`${DOW_LONG[weekday]}${today ? ", today" : ""}: ${count}`}>
              <span>{DOW_SHORT[weekday]}</span>
              <div className="habit-count" aria-hidden="true">{available ? `${d.done}/${d.total}` : "·"}</div>
            </div>
          );
        })}
      </div>
      <div className="member-bux"><Pixel grid={DOLLAR_BILL} scale={2} /><b>{member.dollars} BUX</b></div>
      {isMe && member.tomatoed && <button className="btn" onClick={onLog}>Log a habit to wash up</button>}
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
  const resident = town.members.find(m => m.id === town.me?.id);
  const scene = useMemo(() => me.look ? tileScene(me.look, { mood: moodFromBars(resident?.bars ?? 0), tomatoed: resident?.tomatoed, frame, w: 60, h: 50, hearts: true }) : null, [me.look, resident, frame]);
  return (
    <Sheet onClose={onClose} label="Bus stop">
      <div className="row"><div className="step grow">Bus stop</div><button className="x" onClick={onClose}>Close</button></div>
      {inTown.length > 0 && <SectionTabs sections={["Arrival", "Town"] as const} selected={section} onSelect={setSection} label="Bus stop sections" />}
      {section === "Arrival" && <>
        {scene && <div className="center bus-art"><Pixel grid={scene} scale={3} label="you at the bus stop" /></div>}
        <PixelText text="Next bus: Monday" />
        <p className="sub">New people move in at the start of each week so this week stays fair. Your building is going up on the empty lot.</p>
        <div className="card row" style={{ padding: "8px 12px", gap: 12 }}><span className="big">{days}</span><span className="sub2">day{days === 1 ? "" : "s"} until you get someone to look after</span></div>
      </>}
      {section === "Town" && (
        <div className="card pad"><div className="k" style={{ marginBottom: 6 }}>Already in town</div>
          <div className="heads">{inTown.map(m => <div className="head" key={m.id}><Pixel grid={headGrid(m.look!, m, currentAvatarBg())} scale={2} label={m.name} /><span>{m.name}</span></div>)}</div></div>
      )}
      <p className="note">Until then, practice: log your habits and look after your own little you.</p>
      <button className="btn" onClick={onPractice}>Practice today</button>
    </Sheet>
  );
}
