import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { activeOn, dailyCheckIn, getTown, myHabits, rollover, updateProfile, type Habit, type TownData } from "./lib/api";
import { createDailyCheckIn } from "./lib/daily-check-in";
import { Auth, ProfileStep } from "./screens/Auth";
import { HabitsStep } from "./screens/HabitsStep";
import { Customizer } from "./screens/Customizer";
import { NameGroup, NeedInvite, WaitingRoom } from "./screens/GroupSetup";
import { Home } from "./screens/Home";
import { PixelText } from "./ui/Pixel";
import { InstallApp } from "./screens/InstallApp";
import { registerSW } from "./lib/push";
import { unlockAudio } from "./lib/sound";
import { EntrySkyline } from "./ui/EntrySkyline";
import { SetupBack } from "./ui/CloseButton";
import { useFrame } from "./ui/useFrame";
import { NotifySetup } from "./screens/NotifySetup";

const checkIn = createDailyCheckIn({
  claim: dailyCheckIn, uuid: () => crypto.randomUUID(),
  storage: {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  },
});

function readInvite(): string | null {
  const m = location.pathname.match(/^\/join\/([a-z0-9]{6})\/?$/i);
  const q = new URLSearchParams(location.search).get("invite");
  const code = (m?.[1] || q || "").toUpperCase();
  try {
    if (/^[A-Z0-9]{6}$/.test(code)) sessionStorage.setItem("pn.invite", code);
    const saved = sessionStorage.getItem("pn.invite") || "";
    return /^[A-Z0-9]{6}$/.test(saved) ? saved : null;
  } catch { return /^[A-Z0-9]{6}$/.test(code) ? code : null; }
}
function clearInvite() { try { sessionStorage.removeItem("pn.invite"); } catch { /* ignore */ } if (location.pathname.startsWith("/join/")) history.replaceState(null, "", "/"); }

type PendingNotice = { owner: string; day: string };
const noticeKey = (owner: string) => `pn.daily-check-in-notice.${owner}`;
function readNotice(owner: string): PendingNotice | null {
  try {
    const day = localStorage.getItem(noticeKey(owner));
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) return { owner, day };
  } catch { /* Keep the notice in memory when storage is unavailable. */ }
  return null;
}
function saveNotice(notice: PendingNotice) { try { localStorage.setItem(noticeKey(notice.owner), notice.day); } catch { /* Best effort. */ } }
function clearNotice(notice: PendingNotice) { try { localStorage.removeItem(noticeKey(notice.owner)); } catch { /* Best effort. */ } }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [town, setTown] = useState<TownData | null>(null);
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [err, setErr] = useState("");
  const [invite, setInvite] = useState(readInvite);
  const [checkInNotice, setCheckInNotice] = useState<PendingNotice | null>(null);
  const [setupVersion, setSetupVersion] = useState(0);
  const auth = useRef({ id: "", generation: 0 });
  const loadVersion = useRef(0);
  const dismissCheckIn = useCallback(() => {
    if (checkInNotice) clearNotice(checkInNotice);
    setCheckInNotice(null);
  }, [checkInNotice]);

  useEffect(() => {
    const acceptSession = (s: Session | null) => {
      if (auth.current.id !== (s?.user.id || "")) {
        auth.current = { id: s?.user.id || "", generation: auth.current.generation + 1 };
        setTown(null); setHabits(null); setCheckInNotice(s ? readNotice(s.user.id) : null);
      }
      setSession(s);
    };
    let authEvent = false;
    supabase.auth.getSession().then(({ data }) => { if (!authEvent) acceptSession(data.session); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { authEvent = true; acceptSession(s); });
    registerSW();
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: false });
    return () => {
      authEvent = true;
      auth.current = { id: "", generation: auth.current.generation + 1 };
      data.subscription.unsubscribe(); window.removeEventListener("pointerdown", unlock);
    };
  }, []);

  const loadTown = useCallback(async function load() {
    const account = auth.current;
    if (!account.id) return;
    const version = ++loadVersion.current;
    const isCurrent = () => auth.current === account;
    try {
      let t = await getTown();
      if (!isCurrent() || (t.me && t.me.id !== account.id)) return;
      if (t.group?.needs_rollover) { await rollover().catch(() => {}); t = await getTown(); }
      if (!isCurrent()) return;
      const hs = await myHabits();
      if (!isCurrent() || version !== loadVersion.current || (t.me && t.me.id !== account.id)) return;
      if (t.me?.group_id && invite) { clearInvite(); setInvite(null); }
      setTown(t);
      setHabits(hs);
      setErr("");
      // Start with the first authenticated profile load, including onboarding and
      // waiting/solo players. The UI never waits on a reward request.
      if (t.me) void checkIn(account.id, t.today, isCurrent).then(result => {
        if (!isCurrent()) return;
        if (result.notice) {
          const notice = { owner: account.id, day: t.today };
          saveNotice(notice); setCheckInNotice(notice);
        }
        if (result.refresh) void load().catch(() => {});
      }).catch(() => { /* Retain the request for the next refresh/foreground entry. */ });
    } catch (e: any) {
      if (isCurrent() && version === loadVersion.current) setErr(e.message || "Could not load your town.");
      throw e;
    }
  }, [invite]);

  const refresh = useCallback(() => loadTown().catch(() => {}), [loadTown]);
  // Settings and the waiting room ask for the join-or-create screen without leaving their town.
  const [addingTown, setAddingTown] = useState<"join" | "create" | null>(null);
  useEffect(() => {
    const open = (event: Event) => setAddingTown((event as CustomEvent).detail === "create" ? "create" : "join");
    window.addEventListener("pn:add-town", open);
    return () => window.removeEventListener("pn:add-town", open);
  }, []);
  useEffect(() => { if (session) refresh(); }, [session?.user.id, refresh]);
  // refresh when the app comes back to the foreground
  useEffect(() => {
    const on = () => { if (!document.hidden && session) refresh(); };
    document.addEventListener("visibilitychange", on);
    window.addEventListener("online", on);
    return () => { document.removeEventListener("visibilitychange", on); window.removeEventListener("online", on); };
  }, [session, refresh]);

  let body: React.ReactNode;
  if (session === undefined) body = <Loading />;
  else if (!session) body = <Auth invite={invite} />;
  else if (!town || !habits) body = err ? <ErrorScreen msg={err} onRetry={refresh} /> : <Loading />;
  else if (!town.me) body = <ErrorScreen msg="Your profile is missing." onRetry={refresh} />;
  else if (!town.me.pronouns) body = <ProfileStep id={town.me.id} onDone={refresh} />;
  else if (activeOn(habits, town.today).length === 0 && !habits.some(h => h.starts_on > town.today)) body = <HabitsStep initial={[]} onDone={refresh} />;
  else if (!town.me.look) body = <Customizer initial={null} step="Step 3 of 3" saveLabel="Save my look" onSave={async look => {
    await updateProfile(town.me!.id, { look });
    await refresh();
  }} />;
  else if (!town.me.group_id && !localStorage.getItem(`pn.device-setup.${town.me.id}`)) body = <DeviceOnboarding key={`${town.me.id}-${setupVersion}`} me={town.me} refresh={refresh} onDone={() => {
    localStorage.setItem(`pn.device-setup.${town.me!.id}`, "done");
    setSetupVersion(v => v + 1);
  }} />;
  else if (!town.me.group_id) body = <NoGroup invite={invite} startWithCode onDone={refresh} />;   // new players enter a code first; creating a town is the second choice
  else if (addingTown) body = <NoGroup key={addingTown} invite={null} startWithCode={addingTown === "join"} onCancel={() => setAddingTown(null)} onDone={() => { setAddingTown(null); void refresh(); }} />;
  else if (!town.group?.current_week) body = <WaitingRoom key={town.group?.id} town={town} onStarted={refresh} />;
  else body = <Home key={town.group?.id} town={town} habits={habits} refresh={refresh} refreshTomatoes={loadTown}
    checkInNotice={checkInNotice?.owner === session.user.id && checkInNotice.day === town.today} onDismissCheckIn={dismissCheckIn} />;

  return <div className="app">{body}</div>;
}

function DeviceOnboarding({ me, refresh, onDone }: { me: NonNullable<TownData["me"]>; refresh: () => Promise<void>; onDone: () => void }) {
  const [stage, setStage] = useState<"install" | "notifications" | "look">("install");
  // Back from the first device step returns to the look editor, then forward again.
  if (stage === "look") return <Customizer initial={me.look ?? null} step="Step 3 of 3" saveLabel="Save my look" onCancel={() => setStage("install")} onSave={async look => {
    await updateProfile(me.id, { look });
    await refresh();
    setStage("install");
  }} />;
  if (stage === "install") return <InstallApp onContinue={() => setStage("notifications")} onBack={() => setStage("look")} />;
  return <div className="screen follow-time entry-screen install-setup">
    <EntrySkyline />
    <SetupBack onClick={() => setStage("install")} />
    <PixelText text="Notifications" />
    <p className="sub">Recommended. Stay in the loop with your town.</p>
    <NotifySetup compact showInstall={false} />
    <button className="btn" onClick={onDone}>Continue to town</button>
  </div>;
}

function NoGroup({ invite, onDone, onCancel, startWithCode = false }: { invite: string | null; onDone: () => void; onCancel?: () => void; startWithCode?: boolean }) {
  const [screens, setScreens] = useState([!!invite || startWithCode]);
  const join = screens[screens.length - 1];
  const back = screens.length > 1 ? () => setScreens(previous => previous.slice(0, -1)) : onCancel;
  return join ? <NeedInvite initialCode={invite || ""} onJoined={onDone} onCreate={() => setScreens(previous => [...previous, false])} onCancel={back} /> : <NameGroup onDone={onDone} onJoin={() => setScreens(previous => [...previous, true])} onCancel={back} />;
}

function Loading() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = useFrame(2, !reducedMotion);
  return <div className="screen follow-time entry-screen loading-screen" style={{ justifyContent: "center", alignItems: "center" }}>
    <EntrySkyline />
    <div className="loading-title" role="status"><PixelText text={`Loading${".".repeat(reducedMotion ? 3 : frame % 4)}`} /></div>
  </div>;
}
function ErrorScreen({ msg, onRetry }: { msg: string; onRetry: () => void }) {
  return (
    <div className="screen follow-time" style={{ justifyContent: "center" }}>
      <PixelText text="Hmm" />
      <div className="err">{msg}</div>
      <button className="btn" onClick={onRetry}>Try again</button>
      <button className="linkbtn" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
