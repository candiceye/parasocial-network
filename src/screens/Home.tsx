import { CloseButton } from "../ui/CloseButton";
import { CARE, CareAction, careKey, careFullMessage } from "./Care";
import { SignShop, SignEditor, SignView, MARKER_ITEM, signRequestKey, welcomeMessage } from "./Billboard";
import { History } from "./History";
import { DOLLAR_BILL, HISTORY_SCROLL, HUD_CROWN, HUD_SHOP, INVENTORY_SACK, shopWithSparkles } from "../pixel/icons";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TOMATO } from "../pixel/props";
import { TomatoAction, tomatoBlock, tomatoRequestKey } from "./Tomatoes";
import { throwEnd, throwHit, throwWalkSteps, TownView } from "./TownView";
import { BusStopSheet, MemberSheet, Sheet } from "./Sheets";
import { Reveal, Review } from "./Weekly";
import { Settings } from "./Settings";
import { TownSwitcher } from "./TownSwitcher";
import { WelfareSheet } from "./Welfare";
import { House } from "./House";
import { getHomes } from "../lib/homes";
import { EMPTY_HOME, type HomeState } from "../../shared/furniture";
import { getWelfare, type WelfareVisit } from "../lib/welfare";
import { WELFARE_TAP } from "../pixel/dog";
import { Board } from "./Board";
import { AwardNotice, awardChange } from "../ui/AwardNotice";
import { Customizer } from "./Customizer";
import { Icon, Pixel, PixelText, headGrid, characterScene } from "../ui/Pixel";
import { healthOf } from "../../shared/health";
import { useFrame } from "../ui/useFrame";
import { myLogs, updateProfile, type Habit, type TownData } from "../lib/api";
import { isoDow, phaseForHour, weekStart, type Phase } from "../../shared/time";
import { PHASES, groundColor, currentAvatarBg, currentSheetInk } from "../pixel/phase";
import { blank, fromRows, stamp, type Grid } from "../pixel/grid";
import { PixelPanel } from "../ui/PixelPanel";
import { HUD, roundButtonGrid } from "../pixel/hud";
import { setMusicOn, setMusicPhase, setSoundOn, sfx } from "../lib/sound";
import { prefs } from "../lib/prefs";
import { DailyCheckInNotice } from "../ui/DailyCheckInNotice";
import { ItemToast } from "../ui/ItemToast";
import { Sack, type SackItem } from "./Sack";
import { LocustShop, LocustPicker } from "./Locust";
import { STAFF_ITEM, SWARM_STEPS } from "../pixel/locust";
import { SACK_CAPACITY } from "../../shared/inventory";

type TrayItem = "food" | "soap" | "tomato" | "marker" | "staff";
type Overlay = null | { k: "welfare"; id: string } | { k: "house"; id: string } | { k: "use-item"; item: TrayItem } | { k: "care"; item: "food" | "soap" } | { k: "sign" } | { k: "locust" } | { k: "signview" } | { k: "history" } | { k: "shop" } | { k: "balance" } | { k: "inventory" } | { k: "aim" } | { k: "throw"; id: string } | { k: "log" } | { k: "member"; id: string } | { k: "bus" } | { k: "settings"; section?: "Town" } | { k: "review" } | { k: "board" };
type HudCues = { balance: number; shop: boolean; sack: boolean };
/** Align each item on the same grid; the tray adds a soft CSS shadow. */
function homeItemArt(art: Grid): Grid {
  const g = blank(14, 14);
  let bottom = art.h - 1;
  while (bottom > 0 && !art.cells[bottom].some(Boolean)) bottom--;
  stamp(g, art, Math.floor((g.w - art.w) / 2), 10 - bottom);
  return g;
}
const HOME_ITEM_ART = {
  food: homeItemArt(CARE.food.art), soap: homeItemArt(CARE.soap.art),
  tomato: homeItemArt(TOMATO), marker: homeItemArt(MARKER_ITEM), staff: homeItemArt(STAFF_ITEM),
};
/** Starts the swarm once the screen is clear of notices and sheets. */
function SwarmAutoplay({ ready, play }: { ready: boolean; play: () => void }) {
  useEffect(() => { if (ready) play(); }, [ready, play]);
  return null;
}
function UseItemSheet({ item, hint, count, disabled, onUse, onClose }: {
  item: TrayItem; hint: string; count?: number; disabled: boolean; onUse: () => void; onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const trigger = document.activeElement;
    cancel.current?.focus({ preventScroll: true });
    return () => { if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  const name = item === "food" || item === "soap" ? CARE[item].name : item === "staff" ? "locust staff" : item;
  return <Sheet label={`Use 1 ${name}?`} className="sheet card sheet-mid use-item-sheet" aria-modal="true" onClose={onClose}
    onKeyDown={event => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const nodes = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }}>
    <CloseButton className="modal-close-corner" onClick={onClose} />
    <div className="center"><Pixel grid={HOME_ITEM_ART[item]} scale={4} label={item} /></div>
    <strong className="use-item-title">Use 1 {name}?</strong>
    {count !== undefined && <p className="sub2">You have {count} {name} in your sack.</p>}
    {hint && <p className="sub2">{hint}</p>}
    <div className="inventory-actions">
      <button ref={cancel} type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="btn" disabled={disabled} onClick={onUse}>Use</button>
    </div>
  </Sheet>;
}

/** Keep the character card visible but inert underneath an item confirmation/action. */
function WardCareLayer({ children, onClose, stage }: { children: React.ReactNode; onClose: () => void; stage: string }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => { layer.current?.querySelector<HTMLElement>('button:not(:disabled), [role="dialog"]')?.focus({ preventScroll: true }); }, [stage]);
  return <div className="ward-care-layer" ref={layer} onKeyDown={e => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    if (e.key !== "Tab") return;
    const buttons = [...(layer.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    if (!buttons.length) { e.preventDefault(); return; }
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !buttons.includes(document.activeElement as HTMLButtonElement))) { e.preventDefault(); first.focus(); }
  }}>{children}</div>;
}
function readHudCues(owner: string, balance: number): HudCues {
  try {
    const saved = JSON.parse(localStorage.getItem(`pn-hud-cues:${owner}`) || "null");
    if (saved && typeof saved.balance === "number") return { balance: saved.balance, shop: !!saved.shop || balance > saved.balance, sack: !!saved.sack };
  } catch { /* Storage may be unavailable. */ }
  return { balance, shop: balance > 0, sack: false };
}

export function Home({ town, habits, refresh, refreshTomatoes = refresh, checkInNotice = false, onDismissCheckIn }: { town: TownData; habits: Habit[]; refresh: () => Promise<void>; refreshTomatoes?: () => Promise<void>; checkInNotice?: boolean; onDismissCheckIn?: () => void }) {
  const me = town.me!;
  const walletTownId = town.economy_version === 2 ? town.group?.id : undefined;
  const dollars = town.members.find(m => m.id === me.id)?.dollars ?? 0;
  const [hudCues, setHudCues] = useState<HudCues>(() => readHudCues(me.id, dollars));
  useEffect(() => {
    setHudCues(cues => cues.balance === dollars ? cues : { ...cues, balance: dollars, shop: cues.shop || dollars > cues.balance });
  }, [dollars]);
  useEffect(() => { try { localStorage.setItem(`pn-hud-cues:${me.id}`, JSON.stringify(hudCues)); } catch { /* Storage may be unavailable. */ } }, [me.id, hudCues]);
  type Bought = "food" | "soap" | "tomatoes" | "signs" | "staffs";
  const [toast, setToast] = useState<{ item: Bought; n: number } | null>(null);
  const boughtItem = (item: Bought) => { setHudCues(cues => ({ ...cues, sack: true })); setToast(t => ({ item, n: (t?.n ?? 0) + 1 })); };
  const dismissToast = useCallback(() => setToast(null), []);
  const openHud = (k: "inventory" | "history" | "shop" | "balance") => {
    if (k === "inventory") setHudCues(cues => ({ ...cues, sack: false }));
    if (k === "shop") setHudCues(cues => ({ ...cues, shop: false }));
    sfx("tap"); setOverlay({ k });
  };
  const mine = town.members.find(m => m.id === me.id)!;
  const ward = mine?.ward_id ? town.members.find(m => m.id === mine.ward_id) : null;
  const inRing = !!mine?.in_ring;
  const [pickingTown, setPickingTown] = useState(false);
  // Welfare dogs: reloaded with the town, so they leave as soon as the ward is looked after.
  const [visits, setVisits] = useState<WelfareVisit[]>([]);
  useEffect(() => {
    let live = true;
    getWelfare().then(v => { if (live) setVisits(v); }).catch(() => {});
    return () => { live = false; };
  }, [town]);
  // What everyone has in their home. Reloaded with the town, so a purchase shows up for the whole town.
  const [homes, setHomes] = useState<Record<string, HomeState>>({});
  useEffect(() => {
    let live = true;
    getHomes().then(h => { if (live) setHomes(h); }).catch(() => {});
    return () => { live = false; };
  }, [town]);
  const reloadHomes = useCallback(() => getHomes().then(setHomes).catch(() => {}), []);
  const welfareKey = visits.map(v => v.caretaker_id).join(",");
  const welfareIds = useMemo(() => welfareKey ? welfareKey.split(",") : null, [welfareKey]);
  const [overlay, setOverlay] = useState<Overlay>(() => { const q = new URLSearchParams(location.search); return q.has("review") ? { k: "review" } : q.has("board") && town.board ? { k: "board" } : null; });
  const visit = overlay?.k === "welfare" ? visits.find(v => v.caretaker_id === overlay.id) : undefined;
  const [wardCare, setWardCare] = useState<{ item: "food" | "soap" | "tomato"; stage: "confirm" | "use"; target: string; week: string } | null>(null);
  const careTrigger = useRef<HTMLElement | null>(null);
  const closeWardCare = () => {
    setWardCare(null);
    requestAnimationFrame(() => careTrigger.current?.isConnected && careTrigger.current.focus({ preventScroll: true }));
  };
  const [editingLook, setEditingLook] = useState(false);
  const [reviewingHabits, setReviewingHabits] = useState(false);
  const [flight, setFlight] = useState<{ target: string; step: number; walk: number } | null>(null);
  const startThrow = (id: string) => {
    const walk = throwWalkSteps(town.members, town.me!.id, id);
    setFlight({ target: id, walk, step: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? throwHit(walk) : 0 });
  };
  const activeThrow = flight?.target;
  useEffect(() => {
    if (!activeThrow) return;
    const timer = window.setInterval(() => setFlight(f => f && f.step < throwEnd(f.walk) ? { ...f, step: f.step + 1 } : null), 80);
    return () => window.clearInterval(timer);
  }, [activeThrow]);
  const [aimHint, setAimHint] = useState("");
  const [logs, setLogs] = useState<{ habit_id: string; day: string }[]>([]);
  const [phase, setPhase] = useState<Phase>(phaseForHour(new Date().getHours()));
  const [busSeen, setBusSeen] = useState(false);
  const frame = useFrame(5, overlay === null || overlay.k === "aim" || overlay.k === "member" || overlay.k === "log" || overlay.k === "bus");
  const today = town.today;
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
    // The meadow's color in this light, for the strip below the backdrop and Safari's bottom bar.
    root.style.setProperty("--town-ground", groundColor(phase));
    root.dataset.phase = phase;
    if (theme) theme.content = sky;
    return () => {
      root.style.removeProperty("--town-sky");
      root.style.removeProperty("--town-ground");
      delete root.dataset.phase;
      if (theme && previousTheme !== undefined) theme.content = previousTheme;
    };
  }, [phase, showReveal]);
  useEffect(() => { if (!inRing && !busSeen && !showReveal) { setOverlay({ k: "bus" }); setBusSeen(true); } }, [inRing, busSeen, showReveal]);
  // a little buzz when your ward is in trouble and you open the app
  useEffect(() => { const h = ward && healthOf(ward); if (h && Math.min(h.clean, h.fed) <= 1) { const t = setTimeout(() => sfx("stinky"), 400); return () => clearTimeout(t); } }, [ward?.id]);

  const close = () => { setWardCare(null); setOverlay(null); };
  const [, setSoundTick] = useState(0);
  const soundIsOn = prefs.sound || prefs.music;   // read each render, so the Settings toggles stay in sync
  // A small down arrow beside the town name: tapping the name opens the town picker.
  const townCaret = useMemo(() => fromRows(["ooooo", ".ooo.", "..o.."], { o: HUD[phase].ink }, "town caret"), [phase]);
  const roundBtns = useMemo(() => ({ refresh: roundButtonGrid("refresh", HUD[phase]), gear: roundButtonGrid("gear", HUD[phase]), soundOn: roundButtonGrid("soundOn", HUD[phase]), soundOff: roundButtonGrid("soundOff", HUD[phase]) }), [phase]);
  const shopArt = useMemo(() => shopWithSparkles(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : frame), [frame]);
  const hudTool = (k: "inventory" | "history" | "shop" | "balance", label: string, accessibleName: string, art: Grid, scale: number) => (
    <button key={k} type="button" className={`hud-action hud-tool${k === "balance" ? " hud-tool-balance" : ""}${k === "shop" && hudCues.shop ? " hud-cue-shop" : ""}${k === "inventory" && hudCues.sack ? " hud-cue-sack" : ""}`} aria-label={`${accessibleName}${k === "inventory" && hudCues.sack ? ", new item" : ""}`} aria-haspopup="dialog"
      onClick={() => openHud(k)}>
      <span className="hud-tool-art"><Pixel grid={k === "shop" && hudCues.shop ? shopArt : art} scale={scale} /></span>
      <span className="k">{label}</span>
      {k === "inventory" && hudCues.sack && <span className="hud-cue-badge" aria-hidden="true">!</span>}
    </button>
  );
  const sunday = isoDow(today) === 7;
  // The Sunday review banner goes away for the week once the review has been opened.
  const reviewKey = `pn-review-opened:${me.id}`;
  const [reviewOpened, setReviewOpened] = useState(() => { try { return localStorage.getItem(reviewKey); } catch { return null; } });
  const reviewOpen = overlay?.k === "review";
  useEffect(() => {
    if (!reviewOpen) return;
    const week = weekStart(today);
    setReviewOpened(week);
    try { localStorage.setItem(reviewKey, week); } catch { /* Storage may be unavailable. */ }
  }, [reviewOpen, today, reviewKey]);
  // The same goes for the caretaker ranking, which is decided on Sunday afternoon.
  const board = town.board ?? null;
  // The crown and dunce cap move at 3am. Tell the person once when theirs changed since the standing they last saw.
  const awardKey = `pn-award-seen:${me.id}:${town.group?.id}`;
  const heldNow = { crown: !!board?.crown_ids.includes(me.id), dunce: board?.dunce_id === me.id };
  const [awardSeenDay, setAwardSeenDay] = useState<string | null>(null);
  const awardNews = useMemo(() => {
    if (!board || awardSeenDay === board.day) return null;
    let seen: { day?: string; crown?: boolean; dunce?: boolean } = {};
    try { seen = JSON.parse(localStorage.getItem(awardKey) || "{}") || {}; } catch { /* Storage may be unavailable. */ }
    if (seen.day === board.day) return null;
    const leader = board.rows.find(r => board.crown_ids.includes(r.caretaker_id) && r.caretaker_id !== me.id)?.name ?? null;
    return awardChange({ crown: !!seen.crown, dunce: !!seen.dunce }, heldNow, leader, board.week_start !== town.week_start);
  }, [board, awardKey, awardSeenDay, heldNow.crown, heldNow.dunce, me.id, town.week_start]);
  const rememberAward = useCallback(() => {
    if (!board) return;
    try { localStorage.setItem(awardKey, JSON.stringify({ day: board.day, ...heldNow })); } catch { /* Storage may be unavailable. */ }
    setAwardSeenDay(board.day);
  }, [board, awardKey, heldNow.crown, heldNow.dunce]);
  // Nothing changed: quietly note today's standing as seen.
  useEffect(() => { if (board && !awardNews && awardSeenDay !== board.day) rememberAward(); }, [board, awardNews, awardSeenDay, rememberAward]);
  const reviewDue = sunday && inRing && reviewOpened !== weekStart(today);
  const night = phase === "night";

  const count = me.tomatoes ?? 0;
  // Locust staff: how many I hold, today's shelf, and today's swarm.
  const shop = town.shop ?? null, staffs = shop?.staffs ?? 0, stock = shop?.stock;
  const swarmIds = shop?.swarm?.victims ?? null;
  const [swarmStep, setSwarmStep] = useState<number | null>(null);
  useEffect(() => {
    if (swarmStep === null) return;
    if (swarmStep >= SWARM_STEPS) { setSwarmStep(null); return; }
    const timer = window.setTimeout(() => setSwarmStep(step => step === null ? null : step + 1), 60);
    return () => window.clearTimeout(timer);
  }, [swarmStep]);
  // Whoever has not watched today's swarm yet sees it once: the town turns to that block and the swarm flies through.
  const swarmKey = `pn-locust-seen:${me.id}:${town.group?.id}`, swarmDay = shop?.swarm ? shop.day : null;
  const [swarmSeen, setSwarmSeen] = useState(() => { try { return localStorage.getItem(swarmKey); } catch { return null; } });
  const [swarmFocus, setSwarmFocus] = useState<string | null>(null);
  const [swarmNews, setSwarmNews] = useState(false);
  const playSwarm = useCallback(() => {
    if (!shop?.swarm) return;
    const hit = town.members.filter(m => shop.swarm!.victims.includes(m.id)).sort((a, b) => a.slot - b.slot);
    setSwarmFocus(hit[Math.floor(hit.length / 2)]?.id ?? null);
    setSwarmStep(0); setSwarmNews(true); setSwarmSeen(shop.day);
    try { localStorage.setItem(swarmKey, shop.day); } catch { /* Storage may be unavailable. */ }
  }, [shop, town.members, swarmKey]);
  const swarmWaiting = !!swarmDay && swarmSeen !== swarmDay;
  useEffect(() => {
    if (!swarmNews || swarmStep !== null) return;
    const timer = window.setTimeout(() => setSwarmNews(false), 5000);
    return () => window.clearTimeout(timer);
  }, [swarmNews, swarmStep]);
  const locusts = useMemo(() => swarmIds?.length ? { ids: swarmIds, step: swarmStep ?? undefined } : null, [swarmIds?.join(","), swarmStep]);
  const sackItems: SackItem[] = ([
    { kind: "food", name: "Food", art: HOME_ITEM_ART.food, count: me.food ?? 0 },
    { kind: "soap", name: "Soap", art: HOME_ITEM_ART.soap, count: me.soap ?? 0 },
    { kind: "tomato", name: "Tomato", art: HOME_ITEM_ART.tomato, count },
    { kind: "marker", name: "Marker", art: HOME_ITEM_ART.marker, count: me.signs ?? 0 },
    { kind: "staff", name: "Locust staff", art: HOME_ITEM_ART.staff, count: staffs },
  ] as const).flatMap(item => Array.from({ length: item.count }, () => item));
  const sackFull = sackItems.length >= SACK_CAPACITY;
  // Using an item from anywhere (character card, item row, sack) means you've seen
  // what you have, so the sack's "new item" cue clears when the count drops or hits zero.
  const lastSackCount = useRef(sackItems.length);
  useEffect(() => {
    if (sackItems.length < lastSackCount.current || sackItems.length === 0) setHudCues(cues => cues.sack ? { ...cues, sack: false } : cues);
    lastSackCount.current = sackItems.length;
  }, [sackItems.length]);
  // The original block grows when a visible resident reaches the fifth home slot.
  const expandedTown = town.members.some(m => m.look && (m.in_ring || m.ready) && m.slot >= 4);
  const target = overlay?.k === "throw" ? town.members.find(m => m.id === overlay.id) : null;
  const canThrow = town.members.some(m => !tomatoBlock(m, ward?.id) &&
    (count > 0 || sessionStorage.getItem(tomatoRequestKey(me.id, m.id, walletTownId))));
  /** A tap in the town. On a person it opens their card; on their building it goes inside. */
  function tapResident(id: string, home = false) {
    sfx("tap");
    if (id.startsWith(WELFARE_TAP)) { if (overlay?.k !== "aim") setOverlay({ k: "welfare", id: id.slice(WELFARE_TAP.length) }); return; }
    // People at the bus stop have a lot but no house yet.
    if (overlay?.k !== "aim") { setOverlay(home && town.members.find(m => m.id === id)?.in_ring ? { k: "house", id } : { k: "member", id }); return; }
    const resident = town.members.find(m => m.id === id);
    if (!resident) return;
    const blocked = tomatoBlock(resident, ward?.id);
    if (blocked) { setAimHint(resident.tomatoed ? blocked : `${resident.name}: ${blocked}`); return; }
    if (!count && !sessionStorage.getItem(tomatoRequestKey(me.id, id, walletTownId))) { setAimHint("Choose the resident from your last throw to retry."); return; }
    setOverlay({ k: "throw", id });
  }

  if (showReveal) return <Reveal town={town} onDone={refresh} />;

  return (
    <>
      <div className="home-layers" inert={editingLook || reviewingHabits} aria-hidden={editingLook || reviewingHabits || undefined}>
      {checkInNotice && overlay === null && onDismissCheckIn && <DailyCheckInNotice onDismiss={onDismissCheckIn} />}
      {!checkInNotice && overlay === null && awardNews && <AwardNotice change={awardNews} look={mine?.look ?? me.look} onDismiss={rememberAward} />}
      <SwarmAutoplay ready={swarmWaiting && overlay === null && !checkInNotice && !awardNews} play={playSwarm} />
      {toast && (() => {
        const t = toast.item, art = t === "staffs" ? STAFF_ITEM : t === "tomatoes" ? TOMATO : t === "signs" ? MARKER_ITEM : CARE[t].art;
        const name = t === "staffs" ? "Locust staff" : t === "tomatoes" ? "Tomato" : t === "signs" ? "Marker" : CARE[t].name;
        return <ItemToast key={toast.n} art={art} name={name} count={t === "staffs" ? staffs : me[t] ?? 0} onDismiss={dismissToast} />;
      })()}
      {/* Safari tints its top and bottom bars from what touches those page edges: sky above, grass below. */}
      <div className="edge-tint top" aria-hidden="true" /><div className="edge-tint bottom" aria-hidden="true" />
      <TownView members={town.members} wardId={ward?.id || null} meId={me.id} phase={phase} frame={frame} started
        billboard={town.group?.billboard || welcomeMessage(town.group?.name || "your town")} flight={flight} locusts={locusts} welfare={welfareIds} focusId={swarmFocus || ward?.id || me.id} onTap={tapResident} onSignTap={() => { sfx("tap"); setOverlay({ k: "signview" }); }} />
      {overlay?.k !== "aim" && <div className="ov top">
        <div className="titlebar">
          {(town.towns?.length ?? 0) > 1
            ? <button type="button" className="town-title-btn" aria-label={`${town.group?.name}. Switch towns`} aria-haspopup="dialog" onClick={() => { sfx("tap"); setPickingTown(true); }}>
                <PixelText text={town.group?.name || "Parasocial Network"} max={180} scales={[2]} color={HUD[phase].ink} shadow={night ? "#11143a" : "#ffffff"} />
                <Pixel grid={townCaret} scale={2} />
              </button>
            : <PixelText text={town.group?.name || "Parasocial Network"} max={194} scales={[2]} color={HUD[phase].ink} shadow={night ? "#11143a" : "#ffffff"} />}
          <div className="row">
            <button type="button" className="pixbtn" aria-label="Refresh page" title="Refresh page" onClick={() => location.reload()}><Pixel grid={roundBtns.refresh} scale={2} /></button>
            <button type="button" className="pixbtn" aria-label={soundIsOn ? "Turn sound off" : "Turn sound on"} aria-pressed={soundIsOn} title={soundIsOn ? "Sound on" : "Sound off"} onClick={() => { const next = !soundIsOn; setSoundOn(next); setMusicOn(next); setSoundTick(t => t + 1); if (next) sfx("tap"); }}><Pixel grid={soundIsOn ? roundBtns.soundOn : roundBtns.soundOff} scale={2} /></button>
            <button type="button" className="pixbtn" aria-label="Settings" onClick={() => { sfx("tap"); setOverlay({ k: "settings" }); }}><Pixel grid={roundBtns.gear} scale={2} /></button>
          </div>
        </div>
        <div className="hud" style={{ color: HUD[phase].ink }}>
          <div className="hud-personal-tools">
            <button type="button" className="hud-action hud-tool home-profile" aria-label="Open your character card" onClick={() => { sfx("tap"); setOverlay({ k: "member", id: me.id }); }}>
              {me.look && <span className="hud-tool-art hud-profile-art"><Pixel grid={headGrid(mine?.look ?? me.look, healthOf(mine), null, frame)} scale={2} /></span>}
              <span className="k">You</span>
            </button>
            {hudTool("inventory", "Sack", "Open inventory", INVENTORY_SACK, 2)}
            {hudTool("balance", `${dollars} BUX`, `Open balance, ${dollars} BUX`, DOLLAR_BILL, 2)}
          </div>
          <div className="hud-town-row">
          {board && <button type="button" className="hud-action hud-tool" aria-label="Open ranking" aria-haspopup="dialog" onClick={() => { sfx("tap"); setOverlay({ k: "board" }); }}>
            <span className="hud-tool-art"><Pixel grid={HUD_CROWN} scale={2} /></span><span className="k">Ranking</span>
          </button>}
          <div className="hud-town-tools">
            {hudTool("history", "History", "Open History", HISTORY_SCROLL, 2)}
            {hudTool("shop", "Shop", "Open shop", HUD_SHOP, 2)}
          </div>
          </div>
        </div>
      </div>}
      {overlay?.k === "aim" ? <div className="ov bottom">
        <div className="card inventory-aim">
          <Pixel grid={TOMATO} scale={3} />
          <strong role="status" className="grow">{aimHint || "Tap a resident or their home."}</strong>
          <CloseButton aria-label={aimHint ? "Choose another person" : "Close tomato targeting"} onClick={() => { if (aimHint) setAimHint(""); else close(); }} />
        </div>
      </div> : <div className="ov bottom">
        <div className="home-bottom-actions">
          {!ward && <PixelPanel as="button" kind="block" phase={phase} className="home-ward" onClick={() => setOverlay({ k: "bus" })}>Bus stop</PixelPanel>}
        <div className="home-inventory-row">
          {ward?.look && <button type="button" className="home-ward-avatar" aria-label={`Open ${ward.name}'s character card`} aria-haspopup="dialog"
            onClick={() => { sfx("tap"); setOverlay({ k: "member", id: ward.id }); }}>
            <Pixel grid={characterScene(ward.look, { health: healthOf(ward), frame, w: 36, h: 34, cx: 17, shadow: groundColor(phase) })} scale={3} label={ward.name} />
          </button>}
          {/* Notices sit beside the ward. Items live in the Sack. */}
          {(reviewDue || (swarmNews && shop?.swarm)) && <div className="home-notices">
            {swarmNews && shop?.swarm && <div className="banner" role="status"><Pixel grid={STAFF_ITEM} scale={2} />{shop.swarm.by_me ? "You" : shop.swarm.actor_name || "Someone"} sent locusts at the {shop.swarm.block === "east" ? "East" : "West"} block.</div>}
            {reviewDue && <button className="banner" onClick={() => setOverlay({ k: "review" })}><Icon name="pen" />Review your habits for next week.</button>}
          </div>}
        </div>
        <button className="btn home-log" onClick={() => { sfx("tap"); setOverlay({ k: "log" }); }}>Check off a task</button>
        </div>
      </div>}

      {overlay?.k === "use-item" && (() => {
        const item = overlay.item;
        const care = item === "food" || item === "soap";
        const health = ward ? healthOf(ward) : null;
        const info = care ? CARE[item] : null;
        const available = item === "tomato" ? count : item === "marker" ? me.signs ?? 0 : item === "staff" ? staffs : me[item] ?? 0;
        const retryCare = care && !!localStorage.getItem(careKey(me.id, item, true, walletTownId));
        const blocked = retryCare ? "" : available < 1 ? "This item is no longer in your sack."
          : care ? !health ? "You need a ward in the current week to use this."
            : health[info!.meter] >= 3 ? careFullMessage(item, ward?.name || "Your ward") : ""
          : item === "tomato" && !canThrow ? "No one to throw at right now."
          : item === "staff" && shop?.swarm ? "A swarm already hit this town today. Your staff keeps until tomorrow." : "";
        const hint = blocked || (retryCare ? "Retry the previous unconfirmed use." : care ? ""
          : item === "tomato" ? "Choose someone in town to throw it at." : item === "staff" ? "Choose which block of the town to swarm." : "Write a message on your town sign.");
        return <UseItemSheet item={item} hint={hint} disabled={!!blocked} onClose={close} onUse={() => {
          if (blocked) return;
          if (item === "food" || item === "soap") setOverlay({ k: "care", item });
          else if (item === "tomato") { setAimHint(""); setOverlay({ k: "aim" }); }
          else if (item === "staff") setOverlay({ k: "locust" });
          else setOverlay({ k: "sign" });
        }} />;
      })()}
      {overlay?.k === "inventory" && <Sack items={sackItems} onClose={close} onShop={() => { sfx("tap"); setOverlay({ k: "shop" }); }} onUse={item => { sfx("tap"); setOverlay({ k: "use-item", item }); }}>
        {(["food", "soap"] as const).map(item => !(me[item] ?? 0) && localStorage.getItem(careKey(me.id, item, true, walletTownId))
          ? <button key={item} className="linkbtn" onClick={() => setOverlay({ k: "care", item })}>Retry previous {item} use</button> : null)}
        {town.group && !(me.signs ?? 0) && localStorage.getItem(signRequestKey(me.id, town.group.id)) && <button className="linkbtn" onClick={() => setOverlay({ k: "sign" })}>Retry previous marker use</button>}
      </Sack>}
      {overlay?.k === "care" && <Sheet label={`Use ${CARE[overlay.item].name}`} className="sheet card sheet-mid" onClose={close}>
        <CareAction townId={walletTownId} owner={me.id} item={overlay.item} count={me[overlay.item] ?? 0} dollars={dollars} ward={ward} week={town.week_start} using autoStart refresh={refreshTomatoes} onClose={close} />
      </Sheet>}
      {overlay?.k === "signview" && town.group && <Sheet label="Town sign" onClose={close}>
        <SignView owner={me.id} townId={town.group.id} message={town.group.billboard || welcomeMessage(town.group.name)} author={town.group.billboard ? town.group.billboard_by : null} count={me.signs ?? 0}
          onChange={() => setOverlay({ k: "sign" })} onClose={close} />
      </Sheet>}
      {overlay?.k === "sign" && town.group && <Sheet label="Use a marker" className="sheet card sheet-mid" onClose={close}>
        <SignEditor owner={me.id} townId={town.group.id} townName={town.group.name} count={me.signs ?? 0} refresh={refreshTomatoes} onClose={close} />
      </Sheet>}
      {overlay?.k === "locust" && town.group && <Sheet label="Use a locust staff" className="sheet card sheet-mid" onClose={close}>
        <LocustPicker owner={me.id} townId={town.group.id} count={staffs} usedToday={!!shop?.swarm} refresh={refreshTomatoes} onClose={close}
          onSent={close} />
      </Sheet>}
      {overlay?.k === "throw" && <Sheet label="Throw a tomato" onClose={close}>
        {target ? <>
          <div className="card ward">{target.look && <Pixel grid={headGrid(target.look, healthOf(target), currentAvatarBg())} scale={3} />}<strong>Throw a tomato at {target.name}?</strong></div>
          <TomatoAction townId={walletTownId} key={target.id} owner={me.id} count={count} dollars={dollars} target={target.id} dirty={!!target.tomatoed} blocked={tomatoBlock(target, ward?.id)} refresh={refreshTomatoes} onCancel={close} onThrown={id => {
            close();
            startThrow(id);
          }} />
        </> : <><div>This resident has left town.</div><CloseButton  onClick={close} /></>}
      </Sheet>}
      {overlay?.k === "history" && <History members={town.members} phase={phase} key={town.group?.id} onClose={close} />}
      {overlay?.k === "balance" && <Sheet label="BUX balance" className="sheet card sheet-mid" onClose={close}>
        <div className="row"><Pixel grid={DOLLAR_BILL} scale={2} /><strong className="grow modal-inline-label">You have {dollars} BUX.</strong>
          <CloseButton  aria-label="Close balance" onClick={close} /></div>
        <p className="sub2">Earn more by doing your habits.</p>
        <button type="button" className="btn" onClick={close}>Got it</button>
      </Sheet>}
      {overlay?.k === "shop" && (
        <Sheet label="Shop" onClose={close}>
          <div className="row">
            <PixelText text="Shop" color={currentSheetInk()} shadow="" />
            <CloseButton  onClick={close} />
          </div>
          <div className="sub2">You have {dollars} BUX. Purchases stay in your sack until used.</div>
          {sackFull && <p className="sub2" role="status">Your sack is full. Use an item to make room.</p>}
          {(["food", "soap"] as const).map(item => <CareAction townId={walletTownId} key={item} owner={me.id} item={item} count={me[item] ?? 0} dollars={dollars} sackFull={sackFull} left={stock?.[item].left} week={town.week_start} refresh={refreshTomatoes} onBought={() => boughtItem(item)} />)}
          <TomatoAction townId={walletTownId} owner={me.id} count={me.tomatoes ?? 0} dollars={dollars} sackFull={sackFull} left={stock?.tomato.left} refresh={refreshTomatoes} onBought={() => boughtItem("tomatoes")} />
          {town.group && expandedTown && <SignShop townWallets={!!walletTownId} owner={me.id} townId={town.group.id} dollars={dollars} sackFull={sackFull} left={stock?.marker.left} refresh={refreshTomatoes} onUse={() => setOverlay({ k: "sign" })} onBought={() => boughtItem("signs")} />}
          {town.group?.current_week && shop && <LocustShop owner={me.id} townId={town.group.id} dollars={dollars} sackFull={sackFull} left={stock?.staff.left} refresh={refreshTomatoes} onBought={() => boughtItem("staffs")} />}
          {town.group && !expandedTown && <p className="sub2">More items unlock when your town expands.</p>}
        </Sheet>
      )}
      {(overlay?.k === "member" || overlay?.k === "log") && (() => {
        const m = overlay.k === "log" ? (ward || mine) : town.members.find(x => x.id === overlay.id);
        const openItem = (item: "food" | "soap" | "tomato") => {
          if (!m) return;
          careTrigger.current = document.activeElement as HTMLElement;
          setWardCare({ item, stage: "confirm", target: m.id, week: town.week_start });
        };
        return m ? <MemberSheet town={town} member={m} habits={habits} covered={!!wardCare} onCare={openItem} onTomato={() => openItem("tomato")}
          onHome={m.in_ring ? () => { sfx("tap"); setWardCare(null); setOverlay({ k: "house", id: m.id }); } : undefined}
          onEditLook={() => setEditingLook(true)} onChecked={() => { void refresh().catch(() => {}); void myLogs(weekStart(today), today).then(setLogs).catch(() => {}); }}
          onLog={() => setOverlay({ k: "log" })} onMemberChange={id => { setWardCare(null); setOverlay({ k: "member", id }); }} onClose={close} /> : null;
      })()}
      {overlay?.k === "bus" && <BusStopSheet town={town} onClose={close} onPractice={() => setOverlay({ k: "log" })} />}
      {visit && <WelfareSheet visit={visit} town={town} onClose={close} />}
      {overlay?.k === "house" && (() => {
        const m = town.members.find(x => x.id === overlay.id);
        return m ? <House town={town} member={m} home={homes[m.id] ?? EMPTY_HOME} dollars={dollars} townId={walletTownId} onClose={close} onBought={refresh} onChanged={reloadHomes} /> : null;
      })()}
      {pickingTown && <TownSwitcher standalone town={town} onSwitched={refresh} onClose={() => setPickingTown(false)} />}
      {overlay?.k === "settings" && <Settings town={town} initialSection={overlay.section} onClose={close} onEditLook={() => setEditingLook(true)} onReview={() => setReviewingHabits(true)} onChanged={refresh} />}
      {overlay?.k === "board" && board && <Board town={town} board={board} onClose={close} />}
      {overlay?.k === "review" && <Review town={town} habits={habits} logs={logs} onClose={() => { history.replaceState(null, "", "/"); close(); }} onSaved={refresh} />}
      </div>
      {wardCare && (() => {
        const member = town.members.find(m => m.id === wardCare.target);
        if (wardCare.item === "tomato") {
          const blocked = !member ? "This resident has left town." : member.tomatoed ? `${member.name} is already tomatoed!`
            : count < 1 ? "You have no tomatoes! Buy one from the shop." : tomatoBlock(member, ward?.id);
          return <WardCareLayer stage="tomato" onClose={closeWardCare}>
            <Sheet label={blocked ? "Tomato" : `Throw a tomato at ${member!.name}?`} className="sheet card sheet-mid use-item-sheet" tabIndex={-1} aria-modal="true" onClose={closeWardCare}>
              <CloseButton className="modal-close-corner" onClick={closeWardCare} />
              <div className="center"><Pixel grid={TOMATO} scale={4} /></div>
              {blocked ? <><p className="sub">{blocked}</p><button className="btn" onClick={closeWardCare}>Got it</button></> : <>
                <strong className="use-item-title">Throw a tomato at {member!.name}?</strong>
                <TomatoAction townId={walletTownId} key={member!.id} owner={me.id} target={member!.id} count={count} dollars={dollars} dirty={member!.tomatoed}
                  blocked={tomatoBlock(member!, ward?.id)} refresh={refreshTomatoes} onCancel={closeWardCare} onThrown={id => {
                    close();
                    startThrow(id);
                  }} />
              </>}
            </Sheet>
          </WardCareLayer>;
        }
        const item = wardCare.item, available = me[item] ?? 0;
        const health = member ? healthOf(member) : null;
        const retry = !!localStorage.getItem(careKey(me.id, item, true, walletTownId));
        const blocked = !member || member.id !== ward?.id || wardCare.week !== town.week_start ? "Your ward has changed. Close this and try again."
          : retry ? "" : available < 1 ? "This item is no longer in your sack."
          : !health ? "You need a ward in the current week to use this."
          : health[CARE[item].meter] >= 3 ? careFullMessage(item, member.name) : "";
        return <WardCareLayer stage={wardCare.stage} onClose={closeWardCare}>
          {wardCare.stage === "confirm" ? <UseItemSheet item={item} count={available} hint={blocked || (retry ? "Retry the previous unconfirmed use." : "")} disabled={!!blocked}
            onClose={closeWardCare} onUse={() => { if (!blocked) setWardCare({ ...wardCare, stage: "use" }); }} /> :
            <Sheet label={`Use ${CARE[item].name}`} className="sheet card sheet-mid" tabIndex={-1} aria-modal="true" onClose={closeWardCare}>
              <CareAction townId={walletTownId} owner={me.id} item={item} count={available} dollars={dollars} ward={member} week={wardCare.week} using autoStart refresh={refreshTomatoes} onClose={closeWardCare} />
            </Sheet>}
        </WardCareLayer>;
      })()}
      {reviewingHabits && <div className="look-modal-layer">
        <Review modal town={town} habits={habits} logs={logs} onClose={() => setReviewingHabits(false)} onSaved={refresh} />
      </div>}
      {editingLook && <div className="look-modal-layer">
        <Sheet label="Your look" aria-modal="true" className="sheet card look-modal" onClose={() => setEditingLook(false)}>
          <Customizer modal health={healthOf(mine)} initial={me.look} saveLabel="Save my look" onCancel={() => setEditingLook(false)} onSave={async l => {
            await updateProfile(me.id, { look: l });
            await refresh();
            setEditingLook(false);
          }} />
        </Sheet>
      </div>}

    </>
  );
}
