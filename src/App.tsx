import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { activeOn, getTown, joinGroup, myHabits, rollover, updateProfile, type Habit, type TownData } from "./lib/api";
import { Auth } from "./screens/Auth";
import { HabitsStep } from "./screens/HabitsStep";
import { Customizer } from "./screens/Customizer";
import { NameGroup, NeedInvite, WaitingRoom } from "./screens/GroupSetup";
import { Home } from "./screens/Home";
import { PixelText } from "./ui/Pixel";
import { avatarAsset, avatarKey } from "../shared/avatar-icon";
import { AvatarIconContext, InstallApp } from "./screens/InstallApp";
import { isStandalone, registerSW } from "./lib/push";
import { unlockAudio } from "./lib/sound";

function readInvite(): string | null {
  const m = location.pathname.match(/^\/join\/([a-z0-9]+)/i);
  const q = new URLSearchParams(location.search).get("invite");
  const code = m?.[1] || q;
  try {
    if (code) sessionStorage.setItem("pn.invite", code);
    return code || sessionStorage.getItem("pn.invite");
  } catch { return code || null; }
}
function clearInvite() { try { sessionStorage.removeItem("pn.invite"); } catch { /* ignore */ } if (location.pathname.startsWith("/join/")) history.replaceState(null, "", "/"); }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [town, setTown] = useState<TownData | null>(null);
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [err, setErr] = useState("");
  const [invite, setInvite] = useState(readInvite);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setTown(null); setHabits(null); } });
    registerSW();
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: false });
    return () => { data.subscription.unsubscribe(); window.removeEventListener("pointerdown", unlock); };
  }, []);

  const loadTown = useCallback(async () => {
    try {
      let t = await getTown();
      if (t.group?.needs_rollover) { await rollover().catch(() => {}); t = await getTown(); }
      if (t.me && !t.me.group_id && invite) {
        try { await joinGroup(invite); t = await getTown(); } catch (e: any) { setErr(e.message); }
      }
      if (t.me?.group_id && invite) { clearInvite(); setInvite(null); }
      setTown(t);
      setHabits(await myHabits());
      setErr("");
    } catch (e: any) { setErr(e.message || "Could not load your town."); throw e; }
  }, [invite]);

  const refresh = useCallback(() => loadTown().catch(() => {}), [loadTown]);
  useEffect(() => { if (session) refresh(); }, [session?.user.id, refresh]);
  // refresh when the app comes back to the foreground
  useEffect(() => {
    const on = () => { if (!document.hidden && session) refresh(); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [session, refresh]);

  const resident = town?.members.find(m => m.id === town.me?.id);
  const key = town?.me?.look && town.me.id === session?.user.id ? avatarKey(town.me.look, resident) : "";
  const installPage = location.pathname === "/api/avatar" && new URLSearchParams(location.search).get("asset") === "install";
  useEffect(() => {
    if (session === undefined || (session && !key) || (installPage && !key)) return;
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const setLink = (link: HTMLLinkElement | null, href: string) => {
      if (link && link.getAttribute("href") !== href) link.href = href;
    };
    setLink(manifest, key ? avatarAsset(key, "manifest") : "/manifest.webmanifest");
    setLink(apple, key ? avatarAsset(key, "180") : "/icons/apple-touch-icon.png");
    if (installPage && key && !isStandalone() && new URLSearchParams(location.search).get("look") !== key) {
      location.replace(avatarAsset(key, "install"));
    }
  }, [key, session, installPage]);

  let body: React.ReactNode;
  if (session === undefined) body = <Loading />;
  else if (!session) body = <Auth invite={invite} />;
  else if (!town || !habits) body = err ? <ErrorScreen msg={err} onRetry={refresh} /> : <Loading />;
  else if (!town.me) body = <ErrorScreen msg="Your profile is missing." onRetry={refresh} />;
  else if (activeOn(habits, town.today).length === 0 && !habits.some(h => h.starts_on > town.today)) body = <HabitsStep initial={[]} onDone={refresh} />;
  else if (!town.me.look) body = <Customizer initial={null} step="Step 3 of 3" saveLabel="Save my look" onSave={async look => {
    await updateProfile(town.me!.id, { look });
    if (isStandalone()) await refresh();
    else location.assign(avatarAsset(avatarKey(look), "install"));
  }} />;
  else if (installPage && !isStandalone()) body = <InstallApp onContinue={() => location.replace("/")} />;
  else if (!town.me.group_id) body = <NoGroup inviteFailed={!!(invite && err)} onDone={refresh} />;
  else if (!town.group?.current_week) body = <WaitingRoom town={town} onStarted={refresh} />;
  else body = <Home town={town} habits={habits} refresh={refresh} refreshTomatoes={loadTown} />;

  return <AvatarIconContext.Provider value={key}><div className="app">{body}</div></AvatarIconContext.Provider>;
}

function NoGroup({ inviteFailed, onDone }: { inviteFailed: boolean; onDone: () => void }) {
  const [join, setJoin] = useState(inviteFailed);
  return join ? <NeedInvite onJoined={onDone} onCreate={() => setJoin(false)} /> : <NameGroup onDone={onDone} onJoin={() => setJoin(true)} />;
}

function Loading() {
  return <div className="screen follow-time" style={{ justifyContent: "center", alignItems: "center" }}><PixelText text="Loading" /></div>;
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
