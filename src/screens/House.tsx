import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, PixelText } from "../ui/Pixel";
import { useFrame } from "../ui/useFrame";
import { Meters, Sheet } from "./Sheets";
import { currentSheetInk } from "../pixel/phase";
import { furnitureIcon, roomScene, ROOM_H, ROOM_W } from "../pixel/room";
import { FURNITURE, type Furniture } from "../../shared/furniture";
import { healthOf, statusChip, STATUS_SAYS } from "../../shared/health";
import { buyFurniture } from "../lib/homes";
import { sfx } from "../lib/sound";
import type { Member, TownData } from "../lib/api";

/** The largest whole-pixel size at which the room fits this screen, leaving space for the card and button under it. */
const roomScale = () => Math.max(2, Math.min(4, Math.floor(Math.min(window.innerWidth - 8, 520) / ROOM_W), Math.floor((window.innerHeight - 300) / ROOM_H)));

/** The inside of one resident's home. Anyone can look. In your own home, the furniture shop opens from here and nowhere else. */
export function House({ town, member, own, dollars, townId, onClose, onCard, onBought }: {
  town: TownData; member: Member;
  /** Furniture this resident has bought. */
  own: readonly Furniture[];
  /** Your BUX in this town. */
  dollars: number; townId: string | undefined;
  onClose: () => void;
  /** Open this resident's character card (habits, care, tomatoes). */
  onCard: () => void;
  onBought: () => Promise<void> | void;
}) {
  const frame = useFrame();
  const mine = member.id === town.me?.id, health = healthOf(member);
  const night = document.documentElement.dataset.phase === "night";
  const [scale, setScale] = useState(roomScale);
  useEffect(() => { const fit = () => setScale(roomScale()); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit); }, []);
  const [shop, setShop] = useState(false);
  const [busy, setBusy] = useState<Furniture | null>(null);
  const [err, setErr] = useState("");
  // Shown as owned right away, until the town's homes reload with the purchase in them.
  const [bought, setBought] = useState<Furniture[]>([]);
  const has = [...own, ...bought.filter(b => !own.includes(b))];
  async function buy(item: Furniture) {
    if (busy) return;
    setBusy(item); setErr("");
    try { await buyFurniture(item, townId); sfx("coin"); setBought(b => [...b, item]); await onBought(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That didn't go through. Try again."); }
    finally { setBusy(null); }
  }
  if (!member.look) return null;
  const status = health ? STATUS_SAYS[statusChip(health).text]?.[mine ? 1 : 0] : null;
  return (
    <>
      <div className="screen follow-time sky-screen" role="dialog" aria-modal="true" aria-label={mine ? "Your home" : `${member.name}'s home`} inert={shop || undefined} style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}>
        <div className="row"><div className="step grow">{town.group?.name}</div><CloseButton onClick={onClose} /></div>
        <PixelText text={mine ? "Your home" : `${member.name}'s home`} />
        <div className="center" style={{ margin: "0 -16px" }}><Pixel grid={roomScene(member.look, member.slot, health, { night, frame, own: has })} scale={scale} label={mine ? "inside your home" : `inside ${member.name}'s home`} /></div>
        {health && status && <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <strong style={{ font: "800 14px var(--font)" }}>{mine ? "You" : member.name} {status}</strong>
          <Meters health={health} />
        </div>}
        <button type="button" className="btn ghost" onClick={() => { sfx("tap"); onCard(); }}>{mine ? "Your habits" : `${member.name}'s habits`}</button>
        {mine
          ? <div className="screen-foot"><button type="button" className="btn" aria-haspopup="dialog" onClick={() => { sfx("tap"); setErr(""); setShop(true); }}>Furniture shop</button></div>
          : <p className="note">Only {member.name} can furnish this home.</p>}
      </div>
      {shop && createPortal(<div className="town-switcher-layer follow-time">
        <Sheet label="Furniture shop" className="sheet card furniture-shop" aria-modal="true" style={{ maxHeight: "86%" }} onClose={() => { if (!busy) setShop(false); }}>
          <div className="row"><div className="grow"><PixelText text="Furniture" color={currentSheetInk()} shadow="" /></div><CloseButton aria-label="Close furniture shop" disabled={!!busy} onClick={() => setShop(false)} /></div>
          <div className="sub2">You have {dollars} BUX.</div>
          {err && <div className="err" role="alert">{err}</div>}
          {FURNITURE.map(item => {
            const owned = has.includes(item.id), icon = furnitureIcon(item.id, member.look!, member.slot);
            return (
              <div key={item.id} className="shop-item-row">
                <div aria-hidden="true" style={{ width: 66, height: 52, display: "grid", placeItems: "center", flex: "none" }}><Pixel grid={icon} scale={icon.w > 30 ? 1 : 2} /></div>
                <div className="grow"><strong style={{ font: "800 13px var(--font)" }}>{item.name}</strong><div className="sub2">{item.about}</div></div>
                {owned ? <span className="sub2" style={{ minWidth: 60, textAlign: "center" }}>Owned</span>
                  : <button type="button" className="btn small" aria-label={`Buy ${item.name} for ${item.price} BUX`} disabled={!!busy || dollars < item.price} onClick={() => void buy(item.id)}>{busy === item.id ? "Buying" : `${item.price} BUX`}</button>}
              </div>
            );
          })}
        </Sheet>
      </div>, document.querySelector(".app") ?? document.body)}
    </>
  );
}
