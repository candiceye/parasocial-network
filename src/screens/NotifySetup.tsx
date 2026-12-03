import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import { InstallApp } from "./InstallApp";
import { pushTest } from "../lib/api";
import { Icon } from "../ui/Pixel";
import { sfx } from "../lib/sound";

/** Install guide + enable notifications. */
export function NotifySetup({ compact = false, showInstall = true }: { compact?: boolean; showInstall?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [msg, setMsg] = useState("");
  const [testMsg, setTestMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setState); }, []);
  // The test result fades away after 4 seconds.
  useEffect(() => {
    if (!testMsg) return;
    const t = window.setTimeout(() => setTestMsg(""), 4000);
    return () => window.clearTimeout(t);
  }, [testMsg]);

  async function enable() {
    setBusy(true); setMsg(""); sfx("tap");
    try { const s = await enablePush(); setState(s); if (s === "on") { sfx("check"); setMsg("Notifications are on."); } }
    catch (e: any) { setMsg(e.message || "Could not turn on notifications."); }
    finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setTestMsg("");
    try { const r = await pushTest(); setTestMsg(r.sent ? "Test sent" : "No device found. Turn notifications off and on."); }
    catch (e: any) { setTestMsg(e.message); } finally { setBusy(false); }
  }
  async function off() { setBusy(true); await disablePush().catch(() => {}); setState(await pushState()); setBusy(false); }

  return (
    <>
    {showInstall && <div className="install-offer"><InstallApp /></div>}
    {/* Setup screen: a plain button first. The card with the status appears once notifications are on, blocked or unsupported. */}
    {compact && state === "off" ? <>
      <button className="btn" disabled={busy} onClick={enable}>Turn on notifications</button>
      {msg && <div className="sub2" role="status">{msg}</div>}
    </> :
    <div className="card pad notify-setup" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="row"><Icon name="bell" scale={3} /><div className="grow"><div className="k">Notifications</div>
        {!compact && <div className="sub2">Highly recommended. Get a nudge if you haven't logged in by 7pm.</div>}</div></div>
      {state === "needs-install" && <p className="sub">On iPhone, open Parasocial from your Home Screen to turn on notifications.</p>}
      {state === "off" && <button className="btn" disabled={busy} onClick={enable}>Turn on notifications</button>}
      {state === "on" && (
        <>
          <div className="notify-enabled-row">
            <span className="notify-enabled-text" role="status">Notifications are on for this device</span>
            <button className="linkbtn leave-town" disabled={busy} onClick={off}>Turn off</button>
          </div>
        </>
      )}
      {state === "denied" && <div className="sub">Notifications are blocked for this app. Turn them on in your phone or browser settings, then reopen the app.</div>}
      {state === "unsupported" && <div className="sub">This browser can't show notifications. Try Safari on iPhone (from the home screen) or Chrome.</div>}
      {msg && msg !== "Notifications are on." && <div className="sub2" role="status">{msg}</div>}
    </div>}
    {state === "on" && <div className="notify-test">
      <button className="btn ghost" disabled={busy} onClick={test}>Send a test notification</button>
      {testMsg && <div className={testMsg === "Test sent" ? "notify-enabled-text" : "sub2"} role="status">{testMsg}</div>}
    </div>}
    </>
  );
}
