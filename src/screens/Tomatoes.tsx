import { useEffect, useRef, useState } from "react";
import { TomatoRejectedError, buyTomato, throwTomato } from "../lib/api";
import { DOLLAR_BILL } from "../pixel/icons";
import { TOMATO } from "../pixel/props";
import { Pixel } from "../ui/Pixel";
import { sfx } from "../lib/sound";
import { canThrowTomato, healthOf } from "../../shared/health";
import type { Member } from "../lib/api";

/** Why a tomato cannot be thrown at this person right now, or "" when it can. */
export function tomatoBlock(m: Member, wardId?: string | null): string {
  if (m.id === wardId) return "You cannot throw a tomato at your own ward.";
  const health = healthOf(m);
  if (!health) return "At the bus stop. Tomatoes only reach people in town.";
  if (health.splatted) return `${m.name} has already been tomatoed.`;
  if (!canThrowTomato(health)) return "Clean is already 0, so a tomato can't make it worse.";
  return "";
}

export const tomatoRequestKey = (owner: string, target?: string, townId?: string) => JSON.stringify(["pn-tomato", owner, target ?? "shop", ...(townId ? [townId] : [])]);

export function TomatoAction({ owner, townId, target, count, dollars, dirty, blocked = "", sackFull = false, left, refresh, onCancel, onThrown, onBought }: {
  owner: string; townId?: string; target?: string; count: number; dollars: number; dirty?: boolean; blocked?: string; sackFull?: boolean; /** How many the shop has left today. */ left?: number;
  refresh: () => Promise<void>; onCancel?: () => void; onThrown?: (id: string) => void; onBought?: () => void;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const key = tomatoRequestKey(owner, target, townId);
  const [retry, setRetry] = useState(() => !!sessionStorage.getItem(key));
  useEffect(() => {
    if (target && dirty) {
      sessionStorage.removeItem(key);
      setRetry(false);
    }
  }, [key, target, dirty]);
  const unavailable = target ? dirty || !!blocked || (!retry && count < 1) : !retry && (sackFull || dollars < 2 || left === 0);
  async function act() {
    if (locked.current || unavailable) return;
    locked.current = true;
    setBusy(true); setError(""); setNotice("");
    // Keep an uncertain request across sheet closes and reloads so retrying is safe.
    try {
      const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
      sessionStorage.setItem(key, id);
      if (target) await throwTomato(target, id, townId);
      else await buyTomato(id, townId);
      await refresh();
      sessionStorage.removeItem(key);
      setRetry(false);
      sfx(target ? "stinky" : "coin");
      if (target) onThrown?.(target);
      else onBought?.();
      if (target) setNotice("Splat!");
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
  else if (target && blocked) label = "Can't throw";
  if (busy) label = target ? "Throwing…" : "Buying…";
  let hint = "";
  if (target && blocked) hint = blocked;
  else if (target && !count) hint = "Get a tomato in the BUX shop.";
  else if (!target && dollars < 2) hint = "You need 2 BUX to buy a tomato.";
  return <>
    {!target && <div className="shop-item-row">
      <Pixel grid={TOMATO} scale={4} label="Tomato" />
      <div className="grow"><b>Tomato</b><div className="sub2">Throw at a town resident{left !== undefined && <span className="shop-stock">{left === 0 ? "Sold out today" : `${left} left today`}</span>}</div></div>
      <button className="btn" aria-label={retry ? "Retry tomato purchase" : "Buy one tomato for 2 BUX"} title={left === 0 ? "Sold out today" : sackFull ? "Your sack is full" : dollars < 2 ? "You need 2 BUX" : undefined} disabled={busy || unavailable} onClick={act}>{busy ? "…" : retry ? "Retry" : <>2 <Pixel grid={DOLLAR_BILL} scale={2} /></>}</button>
    </div>}
    {target && <><div className="line"><span>Tomatoes in your sack</span><b>{count}</b></div>
    <div className="inventory-actions">
    {onCancel && <button className="btn ghost" disabled={busy} onClick={onCancel}>{notice || dirty ? "Done" : "Cancel"}</button>}
    <button type="button" className="btn" disabled={busy || unavailable} onClick={act}>
      {label}
    </button>
    </div>
    </>}
    <div className="sub2" role="status">{[notice, notice || !target ? "" : hint].filter(Boolean).join(" ")}</div>
    {error && <div className="err" role="alert">{error}</div>}
  </>;
}
