import { useRef, useState } from "react";
import { TomatoRejectedError, buyLocustStaff, useLocustStaff, type Block } from "../lib/api";
import { DOLLAR_BILL } from "../pixel/icons";
import { STAFF_ITEM } from "../pixel/locust";
import { fromRows } from "../pixel/grid";
import { currentSheetInk } from "../pixel/phase";
import { Pixel } from "../ui/Pixel";
import { sfx } from "../lib/sound";

export const LOCUST_PRICE = 5;
const key = (owner: string, townId: string, what: "buy" | "use") => JSON.stringify(["pn-locust", owner, townId, what]);
const ARROW = ["...oo...", "..oo....", ".oo.....", "oooooooo", "oooooooo", ".oo.....", "..oo....", "...oo..."];
const arrow = (dir: Block, ink: string) => fromRows(dir === "west" ? ARROW : ARROW.map(r => [...r].reverse().join("")), { o: ink }, `arrow ${dir}`);

/** Shop row. The staff goes into the sack and is used from there. */
export function LocustShop({ owner, townId, dollars, left, sackFull = false, refresh, onBought }: {
  owner: string; townId: string; dollars: number; left?: number; sackFull?: boolean; refresh: () => Promise<void>; onBought?: () => void;
}) {
  const k = key(owner, townId, "buy");
  const [retry, setRetry] = useState(() => !!sessionStorage.getItem(k));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const soldOut = left === 0;
  const blocked = !retry && (soldOut || sackFull || dollars < LOCUST_PRICE);
  async function buy() {
    if (lock.current || blocked) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const id = sessionStorage.getItem(k) ?? crypto.randomUUID();
      sessionStorage.setItem(k, id);
      await buyLocustStaff(id, townId);
      await refresh();
      sessionStorage.removeItem(k); setRetry(false);
      sfx("coin"); onBought?.();
    } catch (e) {
      if (e instanceof TomatoRejectedError) sessionStorage.removeItem(k);
      setRetry(!!sessionStorage.getItem(k));
      setError(e instanceof Error ? e.message : "Could not buy a staff. Try again.");
      await refresh().catch(() => {});
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="locust-shop">
    <div className="shop-item-row">
      <Pixel grid={STAFF_ITEM} scale={4} label="Locust staff" />
      <div className="grow"><b>Locust staff</b><div className="sub2">Sends locusts at half the town{left !== undefined && <span className="shop-stock">{soldOut ? "Sold out today" : `${left} left today`}</span>}</div></div>
      <button className="btn" aria-label={retry ? "Retry staff purchase" : `Buy one locust staff for ${LOCUST_PRICE} BUX`}
        title={soldOut ? "Sold out today" : sackFull ? "Your sack is full" : dollars < LOCUST_PRICE ? `You need ${LOCUST_PRICE} BUX` : undefined}
        disabled={busy || blocked} onClick={buy}>{busy ? "…" : retry ? "Retry" : <>{LOCUST_PRICE} <Pixel grid={DOLLAR_BILL} scale={2} /></>}</button>
    </div>
    {error && <div className="err" role="alert">{error}</div>}
  </section>;
}

/** Pick the block, then confirm. Everyone living on that block loses 2 Fed and 1 Clean. */
export function LocustPicker({ owner, townId, count, usedToday, refresh, onSent, onClose }: {
  owner: string; townId: string; count: number; usedToday: boolean; refresh: () => Promise<void>; onSent: () => void; onClose: () => void;
}) {
  const k = key(owner, townId, "use");
  const saved = (() => { try { return JSON.parse(sessionStorage.getItem(k) || "null") as { id: string; block: Block } | null; } catch { return null; } })();
  const [pending, setPending] = useState(saved);
  const [block, setBlock] = useState<Block | null>(saved?.block ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const blocked = !pending && (usedToday || count < 1);
  async function send() {
    if (lock.current || !block || blocked) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const request = pending ?? { id: crypto.randomUUID(), block };
      sessionStorage.setItem(k, JSON.stringify(request)); setPending(request);
      await useLocustStaff(request.block, request.id, townId);
      await refresh();
      sessionStorage.removeItem(k); setPending(null);
      sfx("stinky"); onSent();
    } catch (e) {
      if (e instanceof TomatoRejectedError) { sessionStorage.removeItem(k); setPending(null); }
      setError(e instanceof Error ? e.message : "Could not send the swarm. Try again.");
      await refresh().catch(() => {});
    } finally { lock.current = false; setBusy(false); }
  }
  const ink = currentSheetInk();
  const name = (b: Block) => b === "west" ? "West block" : "East block";
  return <section className="locust-picker">
    <div className="shop-item-row"><Pixel grid={STAFF_ITEM} scale={4} label="Locust staff" />
      <div className="grow"><b>Send the swarm where?</b><div className="sub2">Everyone on that block loses 2 Fed and 1 Clean. Locusts stay there until 3am.</div></div></div>
    <div className="locust-blocks" role="group" aria-label="Block">
      {(["west", "east"] as const).map(b => <button key={b} type="button" className={`btn ghost locust-block${block === b ? " on" : ""}`} aria-pressed={block === b}
        disabled={busy || !!pending} onClick={() => { sfx("tap"); setBlock(b); }}>
        {b === "west" && <Pixel grid={arrow(b, ink)} scale={2} />}{name(b)}{b === "east" && <Pixel grid={arrow(b, ink)} scale={2} />}
      </button>)}
    </div>
    {usedToday && !pending && <p className="sub2" role="status">A swarm already hit this town today. Your staff keeps until tomorrow.</p>}
    <div className="inventory-actions">
      <button className="btn ghost" disabled={busy} onClick={onClose}>Cancel</button>
      <button className="btn" disabled={busy || !block || blocked} onClick={send}>{busy ? "Sending…" : pending ? "Retry" : block ? `Swarm the ${name(block)}` : "Pick a block"}</button>
    </div>
    {error && <div className="err" role="alert">{error}</div>}
  </section>;
}
