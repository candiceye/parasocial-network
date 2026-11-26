import { History } from "./History";
import { DOLLAR_BILL, HISTORY_BOOK, HUD_BUX, HUD_SHOP, INVENTORY_SACK } from "../pixel/icons";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { TOMATO } from "../pixel/props";
import { TomatoAction, tomatoRequestKey } from "./Tomatoes";
import { TownView, statusChip } from "./TownView";
import { BusStopSheet, LogSheet, MemberSheet, Sheet } from "./Sheets";
import { Reveal, Review } from "./Weekly";
import { Settings } from "./Settings";
import { Customizer } from "./Customizer";
import { Icon, Pixel, PixelText, headGrid } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { activeOn, myLogs, updateProfile, type Habit, type TownData } from "../lib/api";
import { isoDow, phaseForHour, weekStart, type Phase } from "../../shared/time";
import { PHASES, currentAvatarBg } from "../pixel/phase";
import type { Grid } from "../pixel/grid";
import { PixelPanel } from "../ui/PixelPanel";
import { HUD, roundButtonGrid } from "../pixel/hud";
import { setMusicPhase, sfx } from "../lib/sound";

type Overlay = null | { k: "history" } | { k: "shop" } | { k: "balance" } | { k: "inventory" } | { k: "aim" } | { k: "throw"; id: string } | { k: "log" } | { k: "member"; id: string } | { k: "bus" } | { k: "settings" } | { k: "look" } | { k: "review" };

export function Home({ town, habits, refresh, refreshTomatoes = refresh }: { town: TownData; habits: Habit[]; refresh: () => Promise<void>; refreshTomatoes?: () => Promise<void> }) {
  const me = town.me!;
  const mine = town.members.find(m => m.id === me.id)!;
  const ward = mine?.ward_id ? town.members.find(m => m.id === mine.ward_id) : null;
  const inRing = !!mine?.in_ring;
  const [overlay, setOverlay] = useState<Overlay>(() => new URLSearchParams(location.search).has("review") ? { k: "review" } : null);
  const [flight, setFlight] = useState<{ target: string; step: number } | null>(null);
  const activeThrow = flight?.target;
  useEffect(() => {
    if (!activeThrow) return;
    const timer = window.setInterval(() => setFlight(f => f && f.step < 15 ? { ...f, step: f.step + 1 } : null), 80);
    return () => window.clearInterval(timer);
  }, [activeThrow]);
  const [aimHint, setAimHint] = useState("");
  const [logs, setLogs] = useState<{ habit_id: string; day: string }[]>([]);
  const [phase, setPhase] = useState<Phase>(phaseForHour(new Date().getHours()));
  const [busSeen, setBusSeen] = useState(false);
  const frame = useFrame(5, overlay === null || overlay.k === "aim" || overlay.k === "member" || overlay.k === "log" || overlay.k === "bus");
  const today = town.today;
  const todays = useMemo(() => activeOn(habits, today), [habits, today]);
  const doneToday = useMemo(() => new Set(logs.filter(l => l.day === today).map(l => l.habit_id)), [logs, today]);
  const showReveal = inRing && town.group?.current_week && me.reveal_seen_week !== town.group.current_week;

  useEffect(() => { myLogs(weekStart(today), today).then(setLogs).catch(() => {}); }, [today, town]);
  useEffect(() => {
    const tick = () => setPhase(phaseForHour(new Date().getHours()));
    const id = setInterval(tick, 60_000); return () => clearInterval(id);
  }, []);
  useEffect(() => { setMusicPhase(phase); }, [phase]);
  useLayoutEffect(() => {
    if (showReveal) return;
    const sky = PHASES[phase].sky;
    const root = document.documentElement;
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousTheme = theme?.content;
    root.style.setProperty("--town-sky", sky);
    root.dataset.phase = phase;
    if (theme) theme.content = sky;
    return () => {
      root.style.removeProperty("--town-sky");
      delete root.dataset.phase;
      if (theme && previousTheme !== undefined) theme.content = previousTheme;
    };
  }, [phase, showReveal]);
  useEffect(() => { if (!inRing && !busSeen && !showReveal) { setOverlay({ k: "bus" }); setBusSeen(true); } }, [inRing, busSeen, showReveal]);
  // a little buzz when your ward is in trouble and you open the app
  useEffect(() => { if (ward && ward.bars > 0) { const t = setTimeout(() => sfx("stinky"), 400); return () => clearTimeout(t); } }, [ward?.id]);

  const close = () => setOverlay(null);
  const roundBtns = useMemo(() => ({ refresh: roundButtonGrid("refresh", HUD[phase]), gear: roundButtonGrid("gear", HUD[phase]) }), [phase]);
  const hudTool = (k: "inventory" | "history" | "shop" | "balance", label: string, accessibleName: string, art: Grid, scale: number) => (
    <button key={k} type="button" className="hud-action hud-tool" aria-label={accessibleName} aria-haspopup="dialog"
      onClick={() => { sfx("tap"); setOverlay({ k }); }}>
      <span className="hud-tool-art"><Pixel grid={art} scale={scale} /></span>
      <span className="k">{label}</span>
    </button>
  );
  const sunday = isoDow(today) === 7;
  const night = phase === "night";
  const dollars = mine?.dollars ?? 0;
  const loggedToday = doneToday.size;

  const count = me.tomatoes ?? 0;
  const target = overlay?.k === "throw" ? town.members.find(m => m.id === overlay.id) : null;
  const canThrow = town.members.some(m => m.id !== me.id && !m.tomatoed &&
    (count > 0 || sessionStorage.getItem(tomatoRequestKey(me.id, m.id))));
  function tapResident(id: string) {
    sfx("tap");
    if (overlay?.k !== "aim") { setOverlay({ k: "member", id }); return; }
    const resident = town.members.find(m => m.id === id);
    if (!resident || id === me.id) { setAimHint("Choose someone besides yourself."); return; }
    if (resident.tomatoed) { setAimHint(`${resident.name} is already tomatoed.`); return; }
    if (!count && !sessionStorage.getItem(tomatoRequestKey(me.id, id))) { setAimHint("Choose the resident from your last throw to retry."); return; }
    setOverlay({ k: "throw", id });
  }

  if (showReveal) return <Reveal town={town} onDone={refresh} />;

  return (
    <>
      <TownView members={town.members} wardId={ward?.id || null} meId={me.id} phase={phase} frame={frame} started
        flight={flight} focusId={ward?.id || me.id} onTap={tapResident} />
      {overlay?.k !== "aim" && <div className="ov top">
        <div className="titlebar">
          <PixelText text={town.group?.name || "Parasocial Network"} max={194} scales={[2]} color={night ? "#ffffff" : "#ffffff"} />
          <div className="row">
            <button type="button" className="pixbtn" aria-label="Refresh page" title="Refresh page" onClick={() => location.reload()}><Pixel grid={roundBtns.refresh} scale={2} /></button>
            <button type="button" className="pixbtn" aria-label="Settings" onClick={() => { sfx("tap"); setOverlay({ k: "settings" }); }}><Pixel grid={roundBtns.gear} scale={2} /></button>
          </div>
        </div>
        <div className="hud" style={{ color: HUD[phase].ink }}>
          <PixelPanel kind="cloud" phase={phase} className="hud-badge">
            <button type="button" className="hud-action home-profile" aria-label={`Edit avatar for ${me.name}`} onClick={() => { sfx("tap"); setOverlay({ k: "look" }); }}>
              {me.look && <span className="avatar-tile"><Pixel grid={headGrid(me.look, mine, null, frame)} scale={2} /></span>}
              <span className="home-profile-copy"><span className="v">{me.name}</span>
                {mine && <span className="k">{statusChip(mine, true).text}</span>}</span>
            </button>
            {hudTool("inventory", "Sack", "Open inventory", INVENTORY_SACK, 3)}
            {hudTool("balance", `${dollars} BUX`, `Open balance, ${dollars} BUX`, HUD_BUX, 3)}
          </PixelPanel>
          {hudTool("history", "History", "Open History", HISTORY_BOOK, 3)}
          {hudTool("shop", "Shop", "Open shop", HUD_SHOP, 3)}
        </div>
      </div>}
      {overlay?.k === "aim" ? <div className="ov bottom">
        <div className="card inventory-aim">
          <Pixel grid={TOMATO} scale={3} />
          <strong role="status" className="grow">{aimHint || "Tap a resident or their home."}</strong>
          <button className="x" onClick={close}>Cancel</button>
        </div>
      </div> : <div className="ov bottom">
        {sunday && inRing && <button className="banner" onClick={() => setOverlay({ k: "review" })}><Icon name="pen" />Review your habits for next week.</button>}
        <span className={night ? "hint night" : "hint"}>{loggedToday ? `${loggedToday} of ${todays.length} done today. ` : ""}Tap a person or home for details. Hold a person to react.</span>
        <div className="home-bottom-actions">
          {ward ? <PixelPanel as="button" kind="platform" phase={phase} className="home-ward" onClick={() => tapResident(ward.id)}>
            {ward.look && <span className="avatar-tile"><Pixel grid={headGrid(ward.look, ward, null, frame)} scale={3} /></span>}
            <span className="home-profile-copy"><span className="k">Your ward</span><strong>{ward.name}</strong>
              <span className="sub2">{statusChip(ward, true).text}</span></span>
          </PixelPanel> : <PixelPanel as="button" kind="platform" phase={phase} className="home-ward" onClick={() => setOverlay({ k: "bus" })}>Bus stop</PixelPanel>}
        <button className="btn" onClick={() => { sfx("tap"); setOverlay({ k: "log" }); }}><Icon name="check" />{mine?.tomatoed ? "Log a habit to wash up" : inRing ? "Log a habit" : "Practice today"}</button>
        </div>
      </div>}

      {overlay?.k === "inventory" && <Sheet label="Inventory" onClose={close}>
        <div className="row"><div className="grow"><PixelText text="Inventory" /></div><button className="iconbtn" aria-label="Close inventory" onClick={close}><Icon name="x" /></button></div>
        <button className="card inventory-item" disabled={!canThrow} onClick={() => { setAimHint(""); setOverlay({ k: "aim" }); }}>
          <Pixel grid={TOMATO} scale={4} /><span className="grow"><b>Tomatoes</b><small>{canThrow ? "Choose someone to throw at" : count ? "No one to throw at right now" : "Get tomatoes in the shop"}</small></span><strong>×{count}</strong>
        </button>
      </Sheet>}
      {overlay?.k === "throw" && <Sheet label="Throw a tomato" onClose={close}>
        {target ? <>
          <div className="card ward">{target.look && <Pixel grid={headGrid(target.look, target, currentAvatarBg())} scale={3} />}<strong>Throw a tomato at {target.name}?</strong></div>
          <TomatoAction key={target.id} owner={me.id} count={count} dollars={dollars} target={target.id} dirty={target.tomatoed} refresh={refreshTomatoes} onCancel={close} onThrown={id => {
            close();
            setFlight({ target: id, step: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 12 : 0 });
          }} />
        </> : <><div>This resident has left town.</div><button className="x" onClick={close}>Close</button></>}
      </Sheet>}
      {overlay?.k === "history" && <History members={town.members} phase={phase} key={town.group?.id} onClose={close} />}
      {overlay?.k === "balance" && <Sheet label="BUX balance" className="sheet card sheet-mid" onClose={close}>
        <div className="row"><Pixel grid={DOLLAR_BILL} scale={2} /><strong className="grow">You have {dollars} BUX.</strong>
          <button className="iconbtn" aria-label="Close balance" onClick={close}><Icon name="x" /></button></div>
      </Sheet>}
      {overlay?.k === "shop" && (
        <Sheet label="Shop" onClose={close}>
          <div className="row">
            <PixelText text="Shop" />
            <button className="x" onClick={close}>Close</button>
          </div>
          <TomatoAction owner={me.id} count={me.tomatoes ?? 0} dollars={dollars} refresh={refreshTomatoes} />
        </Sheet>
      )}
      {overlay?.k === "log" && <LogSheet town={town} habits={todays} done={doneToday} onToggled={() => { refresh(); myLogs(weekStart(today), today).then(setLogs); }} onClose={close} />}
      {overlay?.k === "member" && (() => { const m = town.members.find(x => x.id === overlay.id); return m ? <MemberSheet town={town} member={m} onLog={() => setOverlay({ k: "log" })} onMemberChange={id => setOverlay({ k: "member", id })} onClose={close} /> : null; })()}
      {overlay?.k === "bus" && <BusStopSheet town={town} onClose={close} onPractice={() => setOverlay({ k: "log" })} />}
      {overlay?.k === "settings" && <Settings town={town} onClose={close} onEditLook={() => setOverlay({ k: "look" })} onReview={() => setOverlay({ k: "review" })} onChanged={refresh} />}
      {overlay?.k === "look" && (
        <div className="screen follow-time" style={{ zIndex: 8, padding: 0, background: "var(--town-sky, var(--sky))" }}>
          <Customizer status={mine} initial={me.look} saveLabel="Save my look" onCancel={close} onSave={async l => { await updateProfile(me.id, { look: l }); await refresh(); close(); }} />
        </div>
      )}
      {overlay?.k === "review" && <Review town={town} habits={habits} logs={logs} onClose={() => { history.replaceState(null, "", "/"); close(); }} onDone={async () => { history.replaceState(null, "", "/"); await refresh(); close(); }} />}
    </>
  );
}
