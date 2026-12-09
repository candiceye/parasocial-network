import { useEffect, useRef, useState } from "react";
import { buyCare, useCare, TomatoRejectedError, type CareItem, type Member } from "../lib/api";
import { fromRows } from "../pixel/grid";
import { DOLLAR_BILL, meterPillGrid } from "../pixel/icons";
import { Pixel } from "../ui/Pixel";
import { healthOf, type Health } from "../../shared/health";
import { sfx } from "../lib/sound";
import { useFrame } from "../ui/useFrame";
import { feedingScene } from "../pixel/feeding";
import { currentSheetShadow } from "../pixel/phase";

function FeedingView({ ward, before, after, moving }: { ward: Member; before: Health; after: Health | null; moving: boolean }) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = useFrame(10, moving && !reduced);
  const shown = after && (reduced || frame >= 6) ? after : before;
  const status = ["Very hungry", "Hungry", "Fed", "Full"][Math.max(0, Math.min(3, shown.fed))];
  return <>
    <strong className="feeding-name">{ward.name}</strong>
    <Pixel grid={feedingScene(ward.look!, before, after, frame, CARE.food.art, reduced || !moving, currentSheetShadow())} scale={5} label={`${ward.name}, ${status.toLowerCase()}`} />
    <div className="feeding-meter" role="status" aria-live="polite">
      <span>{status}</span><Pixel grid={meterPillGrid("fed", shown.fed)} scale={3} label={`Fed ${shown.fed} of 3`} />
    </div>
  </>;
}

export const CARE = {
  food: { name: "Food", meter: "fed" as const, label: "Fed", art: fromRows([
    "............", "...bbbbbb...", "..bbhbbhbb..", ".bbbbbbbbbb.", ".tttttttttt.", ".lggllggllg.",
    ".rrrtrrrtrr.", ".yyyyyyyyyy.", ".pppppppppp.", ".bbbbbbbbbb.", "..cccccccc..", "............",
  ], { b: "#e6ad6b", h: "#fff0c1", t: "#f2c780", l: "#8fbc73", g: "#bdd88e", r: "#d97865", y: "#f3cb71", p: "#916048", c: "#c88d55" }, "burger") },
  soap: { name: "Soap", meter: "clean" as const, label: "Clean", art: fromRows([
    ".........bb.", "..b.....b..b", ".b.b.....bb.", "..b.........", "..hhhhhhhh..",
    ".hpppppppph.", ".hppeeeppph.", ".spppppppps.", "..ssssssss..", "............",
  ], { p: "#f2acc3", h: "#ffdae4", s: "#ce7f9b", e: "#dc91ad", b: "#e0f4ef" }, "bar soap") },
};
export const careFullMessage = (item: CareItem, name: string) => `${name} is already ${item === "soap" ? "clean" : "full"}!`;
type Pending = { id: string; townId?: string; target?: string; week?: string };
export const careKey = (owner: string, item: CareItem, use = false, townId?: string) => JSON.stringify(["pn-care", owner, item, use ? "use" : "buy", ...(townId ? [townId] : [])]);
function read(key: string): Pending | null {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}
export function CareAction({ owner, townId, item, count, dollars, ward, week, using = false, autoStart = false, sackFull = false, left, refresh, onClose, onBought }: {
  owner: string; townId?: string; item: CareItem; count: number; dollars: number; ward?: Member | null; week: string;
  using?: boolean; autoStart?: boolean; sackFull?: boolean; /** How many the shop has left today. */ left?: number; refresh: () => Promise<void>; onClose?: () => void; onBought?: () => void;
}) {
  const key = careKey(owner, item, using, townId);
  const [pending, setPending] = useState(() => read(key));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [beforeHealth] = useState(() => ward ? healthOf(ward) : null);
  const [fedSuccess, setFedSuccess] = useState(false);
  const mounted = useRef(true);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!fedSuccess) return;
    const timer = window.setTimeout(() => closeRef.current?.(), 2400);
    return () => window.clearTimeout(timer);
  }, [fedSuccess]);
  const lock = useRef(false);
  const info = CARE[item];
  const h = ward ? healthOf(ward) : null;
  const feeding = using && item === "food" && !!ward?.look && !!beforeHealth;
  const blocked = using ? !h || h[info.meter] >= 3 || count < 1 : sackFull || dollars < 1 || left === 0;
  async function act() {
    if (lock.current || fedSuccess || (!pending && blocked)) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const request = pending || { id: crypto.randomUUID(), townId, ...(using ? { target: ward!.id, week } : {}) };
      localStorage.setItem(key, JSON.stringify(request)); setPending(request);
      if (using) await useCare(item, request.target!, request.week!, request.id, request.townId);
      else await buyCare(item, request.id, request.townId);
      await refresh();
      localStorage.removeItem(key); setPending(null);
      sfx(using ? "sparkle" : "coin");
      if (mounted.current) {
        if (feeding) setFedSuccess(true);
        else if (using) closeRef.current?.();
        else onBought?.();
      }
    } catch (e) {
      if (e instanceof TomatoRejectedError) { localStorage.removeItem(key); setPending(null); }
      setError(e instanceof Error ? e.message : "Could not update. Retry to check the outcome.");
      await refresh().catch(() => {});
    } finally { lock.current = false; setBusy(false); }
  }
  useEffect(() => { if (using && autoStart) void act(); }, []);
  if (feeding) {
    const moving = busy || fedSuccess || (autoStart && !error && (!blocked || !!pending));
    return <section className="care-action feeding-action" aria-busy={busy}>
      <FeedingView key={fedSuccess ? "fed" : "before"} ward={ward!} before={beforeHealth!} after={fedSuccess ? h : null} moving={moving} />
      {error && <p className="sub2" role="alert">Couldn’t confirm that. Please try again.</p>}
      {!busy && !fedSuccess && !pending && h && h.fed >= 3 && <p className="sub2">{careFullMessage("food", ward!.name)}</p>}
      {fedSuccess ? <button className="btn ghost" onClick={onClose}>Done</button> : !busy && (!autoStart || error || blocked) && <div className="inventory-actions">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={!pending && blocked} onClick={act}>{pending ? "Retry" : "Use"}</button>
      </div>}
    </section>;
  }
  return <section className="care-action">
    <div className="shop-item-row">
      <Pixel grid={info.art} scale={4} label={info.name} />
      <div className="grow"><b>{using ? busy ? `Using ${info.name}…` : `Use ${info.name}` : info.name}</b><div className="sub2">{using ? `${count} in your sack` : `+1 ${info.label} for your ward`}{!using && left !== undefined && <span className="shop-stock">{left === 0 ? "Sold out today" : `${left} left today`}</span>}</div></div>
      {!using && <button className="btn" title={left === 0 ? "Sold out today" : sackFull ? "Your sack is full" : dollars < 1 ? "Earn 1 BUX by checking a habit" : undefined} aria-label={`Buy one ${info.name.toLowerCase()} for 1 BUX`} disabled={busy || (!pending && blocked)} onClick={act}>{busy ? "…" : pending ? "Retry" : <>1 <Pixel grid={DOLLAR_BILL} scale={2} /></>}</button>}
    </div>
    {using && <>
      {!pending && (!h ? <div className="sub2">You need a ward in the current week to use this.</div>
        : item === "soap" && h.splatted ? <div className="sub2">Washes off the tomato.</div> : null)}
      {!busy && !pending && h && h[info.meter] >= 3 && <div className="sub2">{careFullMessage(item, ward?.name || "Your ward")}</div>}
      <div className="inventory-actions"><button className="btn ghost" disabled={busy} onClick={onClose}>{pending ? "Close" : "Cancel"}</button>
        <button className="btn" disabled={busy || (!pending && blocked)} onClick={act}>{busy ? "Using…" : pending ? "Retry use" : `Use 1 ${info.name}`}</button></div>
    </>}
    {notice && <div className="sub2" role="status">{notice}</div>}
    {error && <div className="err" role="alert">{error}</div>}
  </section>;
}
