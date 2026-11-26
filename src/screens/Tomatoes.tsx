import { useEffect, useRef, useState } from "react";
import { TomatoRejectedError, buyTomato, throwTomato } from "../lib/api";
import { TOMATO } from "../pixel/props";
import { Pixel } from "../ui/Pixel";
import { sfx } from "../lib/sound";

export const tomatoRequestKey = (owner: string, target?: string) => JSON.stringify(["pn-tomato", owner, target ?? "shop"]);

export function TomatoAction({ owner, target, count, dollars, dirty, refresh, onCancel, onThrown }: {
  owner: string; target?: string; count: number; dollars: number; dirty?: boolean;
  refresh: () => Promise<void>; onCancel?: () => void; onThrown?: (id: string) => void;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const key = tomatoRequestKey(owner, target);
  const [retry, setRetry] = useState(() => !!sessionStorage.getItem(key));
  useEffect(() => {
    if (target && dirty) {
      sessionStorage.removeItem(key);
      setRetry(false);
    }
  }, [key, target, dirty]);
  const unavailable = target ? dirty || (!retry && count < 1) : !retry && dollars < 2;
  async function act() {
    if (locked.current || unavailable) return;
    locked.current = true;
    setBusy(true); setError(""); setNotice("");
    // Keep an uncertain request across sheet closes and reloads so retrying is safe.
    try {
      const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
      sessionStorage.setItem(key, id);
      if (target) await throwTomato(target, id);
      else await buyTomato(id);
      await refresh();
      sessionStorage.removeItem(key);
      setRetry(false);
      sfx(target ? "stinky" : "coin");
      if (target) onThrown?.(target);
      setNotice(target ? "Splat!" : "Tomato added to your sack.");
    } catch (e) {
      if (e instanceof TomatoRejectedError) sessionStorage.removeItem(key);
      setRetry(!!sessionStorage.getItem(key));
      setError(e instanceof Error ? e.message : "Couldn’t update your town. Try again.");
      await refresh().catch(() => {});
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  let label = target ? "Throw a tomato" : "Buy 1 tomato · 2 BUX";
  if (retry) label = target ? "Retry throw" : "Retry purchase";
  if (target && dirty) label = "Already tomatoed";
  if (busy) label = target ? "Throwing…" : "Buying…";
  let hint = "";
  if (target && dirty) hint = "A habit of their own washes it off.";
  else if (target && !count) hint = "Get a tomato in the BUX shop.";
  else if (!target && dollars < 2) hint = "You need 2 BUX to buy a tomato.";
  return <>
    {!target && <div className="card ward">
      <Pixel grid={TOMATO} scale={5} label="Tomato" />
      <div><div className="nm">Tomato</div><div className="sub2">Open your sack to throw one at a town resident.</div></div>
    </div>}
    <div className="line"><span>Tomatoes in your sack</span><b>{count}</b></div>
    {!target && <div className="line"><span>Your balance</span><b>{dollars} BUX</b></div>}
    <div className="inventory-actions">
    {onCancel && <button className="btn ghost" disabled={busy} onClick={onCancel}>{notice || dirty ? "Done" : "Cancel"}</button>}
    <button type="button" className="btn" disabled={busy || unavailable} onClick={act}>
      {label}
    </button>
    </div>
    <div className="sub2" role="status">{[notice, hint].filter(Boolean).join(" ")}</div>
    {error && <div className="err" role="alert">{error}</div>}
  </>;
}
