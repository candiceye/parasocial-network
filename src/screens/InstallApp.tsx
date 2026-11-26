import { createContext, useContext, useEffect, useState } from "react";
import { isIOS, isStandalone } from "../lib/push";
import { PixelText } from "../ui/Pixel";
import { avatarAsset } from "../../shared/avatar-icon";

export const AvatarIconContext = createContext("");

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installedInBrowser = false;
let pending: InstallPrompt | null = null;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  pending = event as InstallPrompt;
});
window.addEventListener("appinstalled", () => { pending = null; installedInBrowser = true; });

export function InstallApp({ onContinue }: { onContinue?: () => void }) {
  const key = useContext(AvatarIconContext);
  const [guide, setGuide] = useState(false);
  const [installed, setInstalled] = useState(() => isStandalone() || installedInBrowser);
  const ios = isIOS();
  const android = /Android/i.test(navigator.userAgent);
  useEffect(() => {
    const done = () => setInstalled(true);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  async function install() {
    if (key && !onContinue) {
      location.assign(avatarAsset(key, "install"));
      return;
    }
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

  if (installed && !onContinue) return null;
  const content = <>
    {onContinue && <><img className="install-icon" src={key ? avatarAsset(key, "192") : "/icons/icon-192.png"} width="96" height="96" alt="Your home-screen icon" /><PixelText text="Parasocial" /><p className="sub">{installed ? "Your app is ready." : "Add your avatar to your home screen to open your town."}</p></>}
    {!installed && !guide && <button className="btn" onClick={install}>{ios || android ? "Add to Home Screen" : "Install Parasocial"}</button>}
    {!installed && guide && <ol className="steps" aria-label="Installation instructions">{steps.map((step, i) => <li key={i}><span className="num">{i + 1}</span><span>{step}</span></li>)}</ol>}
    {onContinue && <button className={installed ? "btn" : "linkbtn"} onClick={onContinue}>{installed || guide ? "Continue setup" : "Maybe later"}</button>}
  </>;
  return onContinue ? <div className="screen install-setup follow-time">{content}</div> : content;
}
