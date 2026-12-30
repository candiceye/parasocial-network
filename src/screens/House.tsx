import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseButton } from "../ui/CloseButton";
import { Pixel, PixelText } from "../ui/Pixel";
import { SectionTabs } from "../ui/SectionTabs";
import { useFrame } from "../ui/useFrame";
import { Sheet } from "./Sheets";
import { currentSheetInk } from "../pixel/phase";
import { cameIn, furnitureIcon, roomScene, ROOM_H, ROOM_W } from "../pixel/room";
import { dragged, fits, nearest, pieces, thingAt, turned } from "../pixel/arrange";
import { arranged, canRecolor, DEFAULT_STYLE, FURNITURE, FURNITURE_COLORS, inUse, spotOf, TV_CHANNELS, type Furniture, type FurnitureSlot, type HomeState, type Spot } from "../../shared/furniture";
import { healthOf } from "../../shared/health";
import { buyFurniture, colorFurniture, placeFurniture, switchTv, useFurniture } from "../lib/homes";
import { sfx } from "../lib/sound";
import type { Member, TownData } from "../lib/api";

/** The largest whole-pixel size at which the room fits the space it is given, between the title and the buttons pinned
    at the bottom. A phone shows it at 2x, the same size as the town. Never smaller: a very short screen scrolls instead. */
const roomScale = (space: HTMLElement) => Math.max(2, Math.min(4, Math.floor((space.clientWidth - 8) / ROOM_W), Math.floor(space.clientHeight / ROOM_H)));
const SECTIONS = ["Furniture", "Pets", "Walls", "Floors"] as const;
const KIND = { Furniture: "furniture", Pets: "pet", Walls: "wall", Floors: "floor" } as const;

/** How far a finger has to travel, in screen pixels, before a press on a thing becomes a drag. */
const DRAG_STARTS = 4;
const sameSpot = (a: Spot | undefined, b: Spot | undefined) => a?.at?.[0] === b?.at?.[0] && a?.at?.[1] === b?.at?.[1] && !!a?.turn === !!b?.turn;

/** The inside of one resident's home. Anyone can look. In your own home, the furniture shop opens from here
    and nowhere else, the TV is yours to switch, and Rearrange lets you move, turn and recolor what you own. */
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
  // After a move, a turn or a new color, what is on screen is ahead of the town's copy until that copy reloads.
  const [arranging, setArranging] = useState(false);
  const [ahead, setAhead] = useState(false);
  useEffect(() => { if (!ahead) setNow(home); }, [home, ahead]);
  const [shop, setShop] = useState(false);
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("Furniture");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const out = arranged(now), hasTv = out.own.includes("tv");
  // The thing that is picked up, and the drag that is moving it: where it was, and where the finger went down.
  const [pick, setPick] = useState<Furniture | null>(null);
  const drag = useRef<{ id: Furniture; from: Spot | undefined; to: Spot | undefined; x: number; y: number; moving: boolean } | null>(null);
  const movable = pieces(out.own), held = arranging && pick && movable.includes(pick) ? pick : null;
  const blocked = !!held && !fits(held, out.layout, out.own);
  const scene = member.look ? roomScene(member.look, member.slot, health, { night, frame, ...out, owners: mine, pick: held, blocked }) : null;
  // Changes are saved one after another, in the order they were made.
  const saves = useRef<{ last: Promise<void>; made: number }>({ last: Promise.resolve(), made: 0 });
  /** Let the town's copy catch up: once everything has saved, reload it. A change made meanwhile waits for the next round. */
  async function catchUp() {
    for (let made = -1; made !== saves.current.made;) {
      made = saves.current.made;
      await saves.current.last;
      await onChanged();
    }
    setAhead(false);
  }
  const save = (run: () => Promise<void>) => {
    setAhead(true);
    saves.current.made++;
    saves.current.last = saves.current.last.then(run).catch(e => {
      // Nothing is kept that did not save: out of Rearrange, and back to the town's copy.
      setErr(e instanceof Error ? e.message : "That didn't save. Try again.");
      setArranging(false); setPick(null);
      void catchUp();
    });
  };
  const withSpot = (id: Furniture, spot: Spot | undefined) => ({ ...out.layout, [id]: { color: out.layout[id]?.color, ...spot } });
  const setSpot = (id: Furniture, spot: Spot | undefined) => setNow(h => { const spots = { ...h.spots }; if (spot) spots[spotOf(id)] = spot; else delete spots[spotOf(id)]; return { ...h, spots }; });
  const moveTo = (id: Furniture, spot: Spot) => { setSpot(id, spot); save(() => placeFurniture(spotOf(id), spot, townId)); };

  async function act(key: string, change: (h: HomeState) => HomeState, run: () => Promise<unknown>, after: () => Promise<void> | void, sound: "coin" | "tap" = "tap") {
    if (busy) return;
    setBusy(key); setErr("");
    try { await run(); sfx(sound); setNow(change); await after(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That didn't go through. Try again."); }
    finally { setBusy(null); }
  }
  // A new thing arrives where it comes. If something was moved there, it goes to the nearest free place.
  async function buy(item: Furniture, slot: FurnitureSlot | null) {
    const after: HomeState = { ...now, items: [...now.items, item], uses: slot ? { ...now.uses, [slot]: item } : now.uses }, next = arranged(after);
    const room = pieces(next.own).includes(item) && !fits(item, next.layout, next.own) ? nearest(item, next.layout[item] ?? {}, next.layout, next.own) : null;
    await act(item, h => ({ ...h, items: [...h.items, item], uses: slot ? { ...h.uses, [slot]: item } : h.uses, spots: room ? { ...h.spots, [spotOf(item)]: room } : h.spots }),
      async () => { await buyFurniture(item, townId); if (room) await placeFurniture(spotOf(item), room, townId).catch(() => {}); }, onBought, "coin");
  }
  const use = (slot: FurnitureSlot, item: Furniture | null) => act(`use ${item ?? slot}`, h => { const uses = { ...h.uses }; if (item) uses[slot] = item; else delete uses[slot]; return { ...h, uses }; }, () => useFurniture(slot, item, townId), onChanged);
  // One button: off, or on at the channel after the last one watched.
  async function pressTv() {
    if (!mine || !hasTv || busy) return;
    setBusy("tv"); setErr("");
    try { const shown = await switchTv(townId); sfx("tap"); setNow(h => ({ ...h, tv: shown })); await onChanged(); }
    catch (e) { setErr(e instanceof Error ? e.message : "The TV didn't switch. Try again."); }
    finally { setBusy(null); }
  }
  /** The thing drawn where the room was touched. A near miss still counts while rearranging: some things are small. */
  function touched(e: { currentTarget: HTMLElement; clientX: number; clientY: number }, among: readonly Furniture[], reach: number): Furniture | null {
    const canvas = e.currentTarget.querySelector("canvas"); if (!canvas || !scene) return null;
    const box = canvas.getBoundingClientRect();
    return thingAt(scene, Math.floor((e.clientX - box.left) / scale), Math.floor((e.clientY - box.top) / scale), among, reach);
  }
  function tapRoom(e: React.MouseEvent<HTMLDivElement>) {
    if (!arranging && touched(e, ["tv"], 1) === "tv") void pressTv();
  }
  // Rearranging: press a thing to pick it up, and drag to move it. Letting go where it does not fit puts it back.
  function pressRoom(e: React.PointerEvent<HTMLDivElement>) {
    if (!arranging || drag.current) return;
    const id = touched(e, movable, 4);
    setErr(""); setPick(id);
    if (!id) return;
    if (id !== held) sfx("tap");
    // (keeps the drag going when the finger leaves the room; a pointer that is already gone cannot be held)
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the drag still works inside the room */ }
    const from = now.spots?.[spotOf(id)];
    drag.current = { id, from, to: from, x: e.clientX, y: e.clientY, moving: false };
  }
  function dragRoom(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moving && Math.hypot(dx, dy) < DRAG_STARTS) return;
    d.moving = true;
    const to = dragged(d.id, d.from, dx / scale, dy / scale);
    if (!sameSpot(to, d.to)) { d.to = to; setSpot(d.id, to); }
  }
  function dropRoom(e: React.PointerEvent<HTMLDivElement>, cancelled = false) {
    const d = drag.current; if (!d) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d.moving || sameSpot(d.to, d.from)) return;
    if (cancelled || !d.to || !fits(d.id, withSpot(d.id, d.to), out.own)) { setSpot(d.id, d.from); if (!cancelled) sfx("undo"); return; }
    moveTo(d.id, d.to);
  }
  function turnPicked() {
    if (!held) return;
    const to = turned(held, out.layout, out.own);
    if (!to) { setErr("It does not fit facing the other way here. Move it somewhere with more room first."); return; }
    setErr(""); sfx("tap"); moveTo(held, to);
  }
  function colorPicked(color: string | null) {
    if (!held || (now.colors?.[held] ?? null) === color) return;
    const id = held;
    setErr(""); sfx("tap");
    setNow(h => { const colors = { ...h.colors }; if (color) colors[id] = color; else delete colors[id]; return { ...h, colors }; });
    save(() => colorFurniture(id, color, townId));
  }
  function doneArranging() {
    sfx("tap"); setPick(null); setArranging(false); drag.current = null;
    if (ahead) void catchUp();
  }
  // Leaving in the middle keeps what was changed too: the town reloads once it has saved.
  function leave() {
    if (ahead) void catchUp();
    onClose();
  }

  if (!member.look || !scene) return null;
  const title = arranging ? "Rearrange" : mine ? "Your home" : `${member.name}'s home`;
  const heldName = held === "bed" && !now.items.includes("bed") ? "Mattress" : FURNITURE.find(f => f.id === held)?.name ?? "";
  const colorable = !!held && canRecolor(held) && now.items.includes(held), heldColor = held ? now.colors?.[held] ?? null : null;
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
        <div className="row"><div className="step grow">{town.group?.name}</div><CloseButton onClick={leave} /></div>
        <PixelText text={title} />
        <div ref={roomSpace} className="center" style={{ flex: "1 1 0", minHeight: 2 * ROOM_H, alignItems: "center", margin: "0 -16px" }}>
          <div style={{ display: "flex", cursor: arranging ? "grab" : mine && hasTv ? "pointer" : undefined, touchAction: arranging ? "none" : undefined, userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
            onClick={tapRoom} onPointerDown={pressRoom} onPointerMove={dragRoom} onPointerUp={dropRoom} onPointerCancel={e => dropRoom(e, true)}>
            <Pixel grid={scene} scale={scale} label={mine ? "inside your home" : `inside ${member.name}'s home`} />
          </div>
        </div>
        {err && !shop && <div className="err" role="alert">{err}</div>}
        {arranging ? <div className="screen-foot">
          {/* One card that never changes size, so the room does not jump under a finger when a thing is picked up. */}
          <div className="card" style={{ display: "grid", padding: "8px 12px" }}>
            <div style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", gap: 6, visibility: held ? "visible" : "hidden" }}>
              <div className="row"><strong className="grow" style={{ font: "800 16px var(--font)" }}>{heldName || "Nothing"}</strong><button type="button" className="btn small ghost" disabled={!held} onClick={turnPicked}>Turn</button></div>
              <div style={{ display: "grid" }}>
                <div role="group" aria-label="Color" style={{ gridArea: "1 / 1", display: "grid", gridTemplateColumns: "repeat(9, minmax(0, 28px))", justifyContent: "space-between", rowGap: 4, visibility: colorable ? "visible" : "hidden" }}>
                  {[null, ...FURNITURE_COLORS].map(color => <button type="button" key={color ?? "came"} disabled={!colorable} aria-label={color ? `Color ${color}` : "The color it came in"} aria-pressed={heldColor === color}
                    className={`sw ${heldColor === color ? "on" : ""}`} style={{ width: "100%", height: "auto", aspectRatio: "1", background: color ?? (held ? cameIn(held, member.look!, member.slot) : "#ffffff") }} onClick={() => colorPicked(color)} />)}
                </div>
                {held && !colorable && <p className="note" style={{ gridArea: "1 / 1", alignSelf: "center" }}>{held === "bed" ? "A bed frame comes with a blanket you can color." : "Pets keep their own colors."}</p>}
              </div>
            </div>
            {!held && <p className="note" style={{ gridArea: "1 / 1", alignSelf: "center" }}>Tap a thing to pick it up. Then drag it where you want it.</p>}
          </div>
          <button type="button" className="btn" onClick={doneArranging}>Done</button>
        </div> : <div className="screen-foot">
          {mine && hasTv && <button type="button" className="btn ghost" disabled={busy === "tv"} aria-label={out.tv ? `Turn the TV off. It is on channel ${out.tv} of ${TV_CHANNELS}` : "Turn the TV on"} onClick={() => void pressTv()}>{out.tv ? "TV off" : "TV on"}</button>}
          {mine
            ? <div className="row"><button type="button" className="btn ghost" onClick={() => { sfx("tap"); setErr(""); setArranging(true); }}>Rearrange</button><button type="button" className="btn" aria-haspopup="dialog" onClick={() => { sfx("tap"); setErr(""); setShop(true); }}>Furniture shop</button></div>
            : <p className="note">Only {member.name} can furnish this home.</p>}
          <p className="note" style={{ opacity: 0.7 }}>This feature is in beta.</p>
        </div>}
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
