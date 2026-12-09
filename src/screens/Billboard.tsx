import { CloseButton } from "../ui/CloseButton";
import { useRef, useState } from "react";
import { TomatoRejectedError, buySign, useSign, writeBillboard } from "../lib/api";
import { MARKER_ITEM, welcomeMessage } from "../pixel/sign-item";
export { MARKER_ITEM, welcomeMessage } from "../pixel/sign-item";
import { DOLLAR_BILL } from "../pixel/icons";
import { billboardFlatGrid } from "../pixel/billboard";
import { Pixel } from "../ui/Pixel";

export const signRequestKey = (owner: string, townId?: string) => JSON.stringify(["pn-sign", owner, townId ?? "shop"]);
type Pending = { id: string; message?: string };
function readPending(key: string): Pending | null {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

export function SignShop({ owner, townId, townWallets = false, dollars, sackFull = false, left, refresh, onUse, onBought }: {
  owner: string; townId: string; townWallets?: boolean; dollars: number; sackFull?: boolean; /** How many the shop has left today. */ left?: number; refresh: () => Promise<void>; onUse: () => void; onBought?: () => void;
}) {
  const key = signRequestKey(owner, townWallets ? `shop:${townId}` : undefined);
  // Complete an uncertain purchase from billboard07 using its original paid RPC.
  const legacyKey = JSON.stringify(["pn-billboard", owner, townId]);
  const [legacy, setLegacy] = useState(() => readPending(legacyKey));
  const [pending, setPending] = useState(() => readPending(key));
  const [bought, setBought] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function buy() {
    if (lock.current || (!pending && !legacy && (sackFull || dollars < 3 || left === 0))) return;
    lock.current = true; setBusy(true); setError("");
    const storageKey = legacy ? legacyKey : key;
    try {
      const request = legacy || pending || { id: crypto.randomUUID() };
      localStorage.setItem(storageKey, JSON.stringify(request));
      if (!legacy) setPending(request);
      if (legacy) await writeBillboard(townId, legacy.message!, legacy.id);
      else await buySign(request.id, townWallets ? townId : undefined);
      await refresh();
      localStorage.removeItem(storageKey);
      if (legacy) setLegacy(null);
      else { setPending(null); setBought(true); onBought?.(); }
    } catch (e) {
      if (e instanceof TomatoRejectedError) {
        localStorage.removeItem(storageKey);
        if (legacy) setLegacy(null); else setPending(null);
      }
      setError(e instanceof Error ? e.message : "Could not buy a marker. Try again.");
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="billboard-shop">
    <div className="shop-item-row"><Pixel grid={MARKER_ITEM} scale={4} label="Marker" /><div className="grow"><b>Marker</b><div className="sub2">Write on your town sign{left !== undefined && <span className="shop-stock">{left === 0 ? "Sold out today" : `${left} left today`}</span>}</div></div>
      {!bought && <button className="btn" aria-label={legacy ? "Retry previous billboard purchase" : pending ? "Retry marker purchase" : "Buy one marker for 3 BUX"} title={left === 0 ? "Sold out today" : sackFull ? "Your sack is full" : dollars < 3 ? "You need 3 BUX" : undefined} disabled={busy || (!pending && !legacy && (sackFull || dollars < 3 || left === 0))} onClick={buy}>
        {busy ? "…" : pending || legacy ? "Retry" : <>3 <Pixel grid={DOLLAR_BILL} scale={2} /></>}
      </button>}
    </div>
    {bought && <><div className="inventory-actions">
      <button className="btn ghost" onClick={() => setBought(false)}>Later</button><button className="btn" onClick={onUse}>Use now</button>
    </div></>}
    {legacy && <div className="sub2">Your previous message purchase is unconfirmed. Retry safely to check its outcome.</div>}
    {error && <div className="err" role="alert">{error}</div>}
  </section>;
}

export function SignEditor({ owner, townId, townName, count, refresh, onClose }: {
  owner: string; townId: string; townName: string; count: number; refresh: () => Promise<void>; onClose: () => void;
}) {
  const key = signRequestKey(owner, townId);
  const [pending, setPending] = useState(() => readPending(key));
  const [message, setMessage] = useState(pending?.message ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const body = message.trim().replace(/\s+/g, " ");
  const valid = [...body].length > 0 && [...body].length <= 60 && !/[\u0000-\u001f\u007f]/.test(body);
  async function use() {
    if (lock.current || (!pending && (!valid || count < 1))) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const request = pending || { id: crypto.randomUUID(), message: body };
      localStorage.setItem(key, JSON.stringify(request)); setPending(request);
      await useSign(townId, request.message!, request.id);
      await refresh();
      localStorage.removeItem(key); setPending(null); onClose();
    } catch (e) {
      if (e instanceof TomatoRejectedError) { localStorage.removeItem(key); setPending(null); }
      setError(e instanceof Error ? e.message : "Could not use your marker. Retry to check its outcome.");
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="billboard-shop">
    <b>Write on the town sign</b>
    <div className="sub2">Uses 1 marker from your sack and replaces the current message. No extra BUX.</div>
    <label htmlFor="sign-message">Your message</label>
    <textarea id="sign-message" className="input" rows={3} value={message} disabled={busy || !!pending}
      onChange={e => setMessage(e.target.value)} placeholder={welcomeMessage(townName)} />
    <div className="sub2">{[...body].length}/60 characters · {count} markers in your sack</div>
    {!count && !pending && <div className="err">Your sack has no markers. Get one in the shop.</div>}
    {pending && <div className="sub2">This use is unconfirmed. Retry safely before writing a new message.</div>}
    <div className="inventory-actions"><button className="btn ghost" disabled={busy} onClick={onClose}>{pending ? "Close" : "Cancel"}</button>
      <button className="btn" disabled={busy || (!pending && (!valid || count < 1))} onClick={use}>{busy ? "Writing…" : pending ? "Retry marker use" : "Use 1 marker"}</button></div>
    {error && <div className="err" role="alert">{error}</div>}
  </section>;
}

/** Tapping the park sign: a straight-on close-up, your marker count, and the way to change it. */
export function SignView({ owner, townId, message, author, count, onChange, onClose }: {
  owner: string; townId: string; message: string; author?: string | null; count: number; onChange: () => void; onClose: () => void;
}) {
  const grid = billboardFlatGrid(message);
  const scale = Math.max(2, Math.min(4, Math.floor(296 / grid.w)));
  const pending = !!readPending(signRequestKey(owner, townId));
  const can = count > 0 || pending;
  return <section className="sign-view">
    <div className="row"><b className="grow">Town sign</b><CloseButton  onClick={onClose} /></div>
    <div className="center sign-view-art"><Pixel grid={grid} scale={scale} label={`The sign says: ${message}`} /></div>
    {author && <div className="sub2 center"><span>Written by <b>{author}</b></span></div>}
    <div className="shop-item-row"><Pixel grid={MARKER_ITEM} scale={4} label="Marker" /><b className="grow">Markers</b><strong>×{count}</strong></div>
    {!can && <div className="sub2 sign-view-hint">You need a marker to change the sign. Get one in the shop.</div>}
    <button className="btn" disabled={!can} onClick={onChange}>Change the sign</button>
  </section>;
}
