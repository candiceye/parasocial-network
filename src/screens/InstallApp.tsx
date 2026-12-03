import { useEffect, useState } from "react";
import { isIOS, isStandalone } from "../lib/push";
import { PixelText } from "../ui/Pixel";
import { EntrySkyline } from "../ui/EntrySkyline";
import { SetupBack } from "../ui/CloseButton";


interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const INSTALL_SEEN_KEY = "pn.install-offer-used";
function wasInstallUsed() { try { return localStorage.getItem(INSTALL_SEEN_KEY) === "1"; } catch { return false; } }
function rememberInstallUse() { try { localStorage.setItem(INSTALL_SEEN_KEY, "1"); } catch { /* Storage is optional. */ } }
let installedInBrowser = false;
let pending: InstallPrompt | null = null;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  pending = event as InstallPrompt;
});
window.addEventListener("appinstalled", () => { pending = null; installedInBrowser = true; rememberInstallUse(); });

export function InstallApp({ onContinue, onBack }: { onContinue?: () => void; onBack?: () => void }) {
  const [guide, setGuide] = useState(false);
  const [installed, setInstalled] = useState(() => isStandalone() || installedInBrowser);
  const [usedInstall, setUsedInstall] = useState(wasInstallUsed);
  const ios = isIOS();
  const android = /Android/i.test(navigator.userAgent);
  useEffect(() => {
    const done = () => { setInstalled(true); setUsedInstall(true); rememberInstallUse(); };
    if (isStandalone() || installedInBrowser) done();
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  async function install() {
    setUsedInstall(true); rememberInstallUse();
    if (guide) { setGuide(false); return; }
    if (installed) { setGuide(true); return; }
    const prompt = pending;
    pending = null;
    if (prompt) {
      try {
        await prompt.prompt();
        if ((await prompt.userChoice).outcome === "accepted") setInstalled(true);
        return;
      } catch { /* Show manual steps if the browser prompt expired. */ }
    }
    setGuide(true);
  }

  const steps = ios ? [
    <>Open this page in <b>Safari</b> and tap <b>Share</b> (the square with an up arrow). It may be under the menu button.</>,
    <>Tap <b>Add to Home Screen</b>. If you see <b>Open as Web App</b>, leave it on. Tap <b>Add</b>.</>,
    <>Open <b>Parasocial</b> from your Home Screen. If asked, sign in with the same account.</>,
  ] : android ? [
    <>Open this page in <b>Chrome</b> and tap the three-dot menu.</>,
    <>Tap <b>Add to Home screen</b> or <b>Install app</b>, then confirm.</>,
    <>Open <b>Parasocial</b> from your home screen.</>,
  ] : [
    <>Open <b>{location.host}</b> on your phone and sign in.</>,
    <>On iPhone, use Safari’s <b>Share</b> menu. On Android, use Chrome’s three-dot menu.</>,
    <>Choose <b>Add to Home Screen</b> or <b>Install app</b> and confirm.</>,
  ];

  const content = <>
    {onContinue && <><img className="install-icon" src="/icons/icon-192.png?v=beanie3" width="96" height="96" alt="Your home-screen icon" /><PixelText text="Parasocial" /><p className="sub">{installed ? "Your app is ready." : "Add Parasocial to your home screen."}</p></>}
    <button className={`btn${installed || usedInstall ? " ghost" : ""}`} aria-expanded={guide} onClick={install}>Install Parasocial on your home screen</button>
    {guide && <ol className="steps card pad" aria-label="Installation instructions">{steps.map((step, i) => <li key={i}><span className="num">{i + 1}</span><span>{step}</span></li>)}</ol>}
    {onContinue && <button className={installed ? "btn" : "linkbtn"} onClick={onContinue}>{installed || guide ? "Continue setup" : "Maybe later"}</button>}
  </>;
  return onContinue ? <div className="screen install-setup follow-time entry-screen"><EntrySkyline />{onBack && <SetupBack onClick={onBack} />}{content}</div> : content;
}
