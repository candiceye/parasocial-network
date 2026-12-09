import { CloseButton } from "../ui/CloseButton";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SACK_CAPACITY } from "../../shared/inventory";
import type { Grid } from "../pixel/grid";
import { currentSheetInk } from "../pixel/phase";
import { Pixel, PixelText } from "../ui/Pixel";
import { Sheet } from "./Sheets";

export type SackItem = { kind: "food" | "soap" | "tomato" | "marker" | "staff"; name: string; art: Grid };

function SackIcon({ art }: { art: Grid }) {
  const host = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(3);
  // Remove the tray's alignment padding so items can fill these smaller slots.
  const grid = useMemo(() => {
    const points = art.cells.flatMap((row, y) => row.flatMap((cell, x) => cell ? [{ x, y }] : []));
    if (!points.length) return art;
    const left = Math.min(...points.map(p => p.x)), right = Math.max(...points.map(p => p.x));
    const top = Math.min(...points.map(p => p.y)), bottom = Math.max(...points.map(p => p.y));
    return { w: right - left + 1, h: bottom - top + 1, cells: art.cells.slice(top, bottom + 1).map(row => row.slice(left, right + 1)) };
  }, [art]);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const resize = () => setScale(Math.max(1, Math.min(4, Math.floor((el.clientWidth - 4) / grid.w), Math.floor((el.clientHeight - 4) / grid.h))));
    const observer = new ResizeObserver(resize); observer.observe(el); resize();
    return () => observer.disconnect();
  }, [grid]);
  return <span className="sack-icon" ref={host}><Pixel grid={grid} scale={scale} /></span>;
}

export function Sack({ items, onUse, onClose, onShop, children }: {
  items: SackItem[]; onUse: (kind: SackItem["kind"]) => void; onClose: () => void; onShop: () => void; children?: ReactNode;
}) {
  const [page, setPage] = useState(0);
  // Keep older, larger inventories accessible while purchases observe the new limit.
  const pages = Math.max(1, Math.ceil(items.length / SACK_CAPACITY));
  const current = Math.min(page, pages - 1), offset = current * SACK_CAPACITY;
  return <Sheet label="Sack" className="sheet card sack-sheet" onClose={onClose}>
    <div className="row">
      <div className="grow"><PixelText text="Sack" color={currentSheetInk()} shadow="" /></div>
      <span className="sub2 modal-inline-label">{items.length}/{SACK_CAPACITY}</span>
      <CloseButton type="button"  aria-label="Close sack" onClick={onClose} />
    </div>
    <div className="sack-grid" role="group" aria-label="Sack slots">
      {Array.from({ length: SACK_CAPACITY }, (_, i) => {
        const item = items[offset + i];
        return item ? <button type="button" className="sack-slot" key={i} aria-label={`Use one ${item.name.toLowerCase()}, slot ${offset + i + 1}`} aria-haspopup="dialog" onClick={() => onUse(item.kind)}>
          <SackIcon art={item.art} />
        </button> : <div className="sack-slot empty" key={i} aria-label={`Empty slot ${offset + i + 1}`} />;
      })}
    </div>
    {pages > 1 && <div className="row">
      <button type="button" className="linkbtn" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
      <span className="grow sub2 center" aria-live="polite">{current + 1} of {pages}</span>
      <button type="button" className="linkbtn" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next</button>
    </div>}
    {children}
    <button type="button" className="btn" onClick={onShop}>Go to shop</button>
  </Sheet>;
}
