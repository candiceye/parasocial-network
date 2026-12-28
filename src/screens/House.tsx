import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, PixelText } from "../ui/Pixel";
import { SectionTabs } from "../ui/SectionTabs";
import { useFrame } from "../ui/useFrame";
import { Sheet } from "./Sheets";
import { currentSheetInk } from "../pixel/phase";
import { furnitureIcon, roomScene, ROOM_H, ROOM_W, tvAt } from "../pixel/room";
import { arranged, DEFAULT_STYLE, FURNITURE, inUse, TV_CHANNELS, type Furniture, type FurnitureSlot, type HomeState } from "../../shared/furniture";
import { healthOf } from "../../shared/health";
import { buyFurniture, switchTv, useFurniture } from "../lib/homes";
import { sfx } from "../lib/sound";
import type { Member, TownData } from "../lib/api";

/** The largest whole-pixel size at which the room fits the space it is given, between the title and the buttons pinned
    at the bottom. A phone shows it at 2x, the same size as the town. Never smaller: a very short screen scrolls instead. */
const roomScale = (space: HTMLElement) => Math.max(2, Math.min(4, Math.floor((space.clientWidth - 8) / ROOM_W), Math.floor(space.clientHeight / ROOM_H)));
const SECTIONS = ["Furniture", "Pets", "Walls", "Floors"] as const;
const KIND = { Furniture: "furniture", Pets: "pet", Walls: "wall", Floors: "floor" } as const;

/** The inside of one resident's home. Anyone can look. In your own home, the furniture shop opens from here
    and nowhere else, and the TV is yours to switch. */
export function House({ town, member, home, dollars, townId, onClose, onBought, onChanged }: {
  town: TownData; member: Member;
  /** What this resident has bought, what they have out, and their TV. */
  home: HomeState;
  /** Your BUX in this town. */
  dollars: number; townId: string | undefined;
  onClose: () => void;
  /** After a purchase: BUX changed, so the town reloads. */
  onBought: () => Promise<void> | void;
  /** After rearranging or switching the TV: only the homes reload. */
  onChanged: () => Promise<void> | void;
}) {
  const frame = useFrame();
  const mine = member.id === town.me?.id, health = healthOf(member);
  const night = document.documentElement.dataset.phase === "night";
  // The room sits in the middle of whatever space is left between the title and the pinned buttons.
  const roomSpace = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(2);
  const hasLook = !!member.look;
  useLayoutEffect(() => {
    const space = roomSpace.current; if (!space) return;
    const fit = () => setScale(roomScale(space));
    fit();
    const watch = new ResizeObserver(fit); watch.observe(space);
    return () => watch.disconnect();
  }, [hasLook]);
  // What is shown right away after a tap, until the town's homes reload with it.
  const [now, setNow] = useState(home);
  useEffect(() => setNow(home), [home]);
  const [shop, setShop] = useState(false);
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("Furniture");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const layout = arranged(now), hasTv = layout.own.includes("tv");

  async function act(key: string, change: (h: HomeState) => HomeState, run: () => Promise<unknown>, after: () => Promise<void> | void, sound: "coin" | "tap" = "tap") {
    if (busy) return;
    setBusy(key); setErr("");
    try { await run(); sfx(sound); setNow(change); await after(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That didn't go through. Try again."); }
    finally { setBusy(null); }
  }
  const buy = (item: Furniture, slot: FurnitureSlot | null) => act(item, h => ({ ...h, items: [...h.items, item], uses: slot ? { ...h.uses, [slot]: item } : h.uses }), () => buyFurniture(item, townId), onBought, "coin");
  const use = (slot: FurnitureSlot, item: Furniture | null) => act(`use ${item ?? slot}`, h => { const uses = { ...h.uses }; if (item) uses[slot] = item; else delete uses[slot]; return { ...h, uses }; }, () => useFurniture(slot, item, townId), onChanged);
  // One button: off, or on at the channel after the last one watched.
  async function pressTv() {
    if (!mine || !hasTv || busy) return;
    setBusy("tv"); setErr("");
    try { const shown = await switchTv(townId); sfx("tap"); setNow(h => ({ ...h, tv: shown })); await onChanged(); }
    catch (e) { setErr(e instanceof Error ? e.message : "The TV didn't switch. Try again."); }
    finally { setBusy(null); }
  }
  function tapRoom(e: React.MouseEvent<HTMLDivElement>) {
    const canvas = e.currentTarget.querySelector("canvas"); if (!canvas) return;
    const box = canvas.getBoundingClientRect();
    if (tvAt(Math.floor((e.clientX - box.left) / scale), Math.floor((e.clientY - box.top) / scale))) void pressTv();
  }

  if (!member.look) return null;
  const title = mine ? "Your home" : `${member.name}'s home`;
  const row = (key: string, icon: React.ReactNode, name: string, about: string, action: React.ReactNode) => (
    <div key={key} className="shop-item-row">
      <div aria-hidden="true" style={{ width: 64, height: 52, display: "grid", placeItems: "center", flex: "none" }}>{icon}</div>
      <div className="grow"><strong style={{ font: "800 12px var(--font)" }}>{name}</strong><div className="sub2">{about}</div></div>
      {action}
    </div>
  );
  const label = (text: string) => <span className="sub2" style={{ minWidth: 60, textAlign: "center" }}>{text}</span>;
  const kind = KIND[section];
  return (
    <>
      <div className="screen follow-time sky-screen" role="dialog" aria-modal="true" aria-label={title} inert={shop || undefined} style={{ zIndex: 8, background: "var(--town-sky, var(--sky))" }}>
        <div className="row"><div className="step grow">{town.group?.name}</div><CloseButton onClick={onClose} /></div>
        <PixelText text={title} />
        <div ref={roomSpace} className="center" style={{ flex: "1 1 0", minHeight: 2 * ROOM_H, alignItems: "center", margin: "0 -16px" }}>
          <div style={{ display: "flex", cursor: mine && hasTv ? "pointer" : undefined }} onClick={tapRoom}>
            <Pixel grid={roomScene(member.look, member.slot, health, { night, frame, ...layout })} scale={scale} label={mine ? "inside your home" : `inside ${member.name}'s home`} />
          </div>
        </div>
        {err && !shop && <div className="err" role="alert">{err}</div>}
        <div className="screen-foot">
          {mine && hasTv && <button type="button" className="btn ghost" disabled={busy === "tv"} aria-label={layout.tv ? `Turn the TV off. It is on channel ${layout.tv} of ${TV_CHANNELS}` : "Turn the TV on"} onClick={() => void pressTv()}>{layout.tv ? "TV off" : "TV on"}</button>}
          {mine
            ? <button type="button" className="btn" aria-haspopup="dialog" onClick={() => { sfx("tap"); setErr(""); setShop(true); }}>Furniture shop</button>
            : <p className="note">Only {member.name} can furnish this home.</p>}
          <p className="note" style={{ opacity: 0.7 }}>This feature is in beta.</p>
        </div>
      </div>
      {shop && createPortal(<div className="town-switcher-layer follow-time">
        <Sheet label="Furniture shop" className="sheet card furniture-shop" aria-modal="true" style={{ maxHeight: "86%" }} onClose={() => { if (!busy) setShop(false); }}>
          <div className="row"><div className="grow"><PixelText text="Furniture" color={currentSheetInk()} shadow="" /></div><CloseButton aria-label="Close furniture shop" disabled={!!busy} onClick={() => setShop(false)} /></div>
          <div className="sub2">You have {dollars} BUX.</div>
          <SectionTabs sections={SECTIONS} selected={section} onSelect={s => { sfx("tap"); setSection(s); }} label="Furniture shop sections" />
          {err && <div className="err" role="alert">{err}</div>}
          {(kind === "wall" || kind === "floor") && <div className="sub2">{kind === "wall" ? "Walls are free. Pick any one." : "Floors are free. Pick any one."}</div>}
          {(kind === "wall" || kind === "floor") && row(`default ${kind}`, <Pixel grid={furnitureIcon(null, member.look!, member.slot, kind)} scale={1} />, DEFAULT_STYLE[kind].name, DEFAULT_STYLE[kind].about,
            inUse(now, kind) === null ? label("In use") : <button type="button" className="btn small ghost" aria-label={`Use ${DEFAULT_STYLE[kind].name}`} disabled={!!busy} onClick={() => void use(kind, null)}>Use</button>)}
          {FURNITURE.filter(item => item.kind === kind).map(item => {
            // Walls and floors are free for everyone, so they count as owned.
            const owned = item.price === 0 || now.items.includes(item.id), icon = furnitureIcon(item.id, member.look!, member.slot), slot: FurnitureSlot | null = item.slot;
            return row(item.id, <Pixel grid={icon} scale={icon.w > 30 ? 1 : 2} />, item.name, item.about,
              !owned ? <button type="button" className="btn small" aria-label={`Buy ${item.name} for ${item.price} BUX`} disabled={!!busy || dollars < item.price} onClick={() => void buy(item.id, slot)}>{busy === item.id ? "Buying" : `${item.price} BUX`}</button>
                : !slot ? label("Owned")
                : inUse(now, slot) === item.id ? label("In use")
                : <button type="button" className="btn small ghost" aria-label={`Use ${item.name}`} disabled={!!busy} onClick={() => void use(slot, item.id)}>Use</button>);
          })}
        </Sheet>
      </div>, document.querySelector(".app") ?? document.body)}
    </>
  );
}
