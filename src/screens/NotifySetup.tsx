import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import { InstallApp } from "./InstallApp";
import { pushTest } from "../lib/api";
import { Icon } from "../ui/Pixel";
import { sfx } from "../lib/sound";

/** Install guide + enable notifications. */
export function NotifySetup({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setState); }, []);

  async function enable() {
    setBusy(true); setMsg(""); sfx("tap");
    try { const s = await enablePush(); setState(s); if (s === "on") { sfx("check"); setMsg("Notifications are on."); } }
    catch (e: any) { setMsg(e.message || "Could not turn on notifications."); }
    finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setMsg("");
    try { const r = await pushTest(); setMsg(r.sent ? "Sent. It should pop up in a few seconds." : "No devices found. Try turning notifications off and on."); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function off() { setBusy(true); await disablePush().catch(() => {}); setState(await pushState()); setBusy(false); }

  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="row"><Icon name="bell" scale={3} /><div className="grow"><div style={{ font: "800 15px var(--font)" }}>Notifications</div>
        {!compact && <div className="sub2">Know when your friend gets stinky, and get a nudge if you haven't logged by 7pm.</div>}</div></div>
      {state === "needs-install" && <p className="sub">On iPhone, open Parasocial from your Home Screen to turn on notifications.</p>}
      <InstallApp />
      {state === "off" && <button className="btn" disabled={busy} onClick={enable}>Turn on notifications</button>}
      {state === "on" && (
        <div className="row" style={{ flexWrap: "wrap" }}>
          <span className="tag" style={{ background: "var(--good)" }}>On for this device</span>
          <button className="btn small ghost" disabled={busy} onClick={test}>Send a test</button>
          <button className="linkbtn" onClick={off}>Turn off</button>
        </div>
      )}
      {state === "denied" && <div className="sub">Notifications are blocked for this app. Turn them on in your phone or browser settings, then reopen the app.</div>}
      {state === "unsupported" && <div className="sub">This browser can't show notifications. Try Safari on iPhone (from the home screen) or Chrome.</div>}
      {msg && <div className="sub2">{msg}</div>}
    </div>
  );
}
