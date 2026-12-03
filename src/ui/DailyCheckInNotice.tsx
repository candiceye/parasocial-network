import { useModalStack } from "./useModalStack";
import { CloseButton } from "./CloseButton";
import { useEffect, useRef } from "react";
import { blank, put, rect } from "../pixel/grid";
import { HUD_BUX } from "../pixel/icons";
import { Pixel } from "./Pixel";
import { useFrame } from "./useFrame";

function rewardArt(frame: number) {
  const g = blank(80, 62);
  const gold = frame % 4 < 2 ? "#ffe99c" : "#f8d36e";
  const cx = 40, cy = 31;
  for (const [dx, dy] of [[0, -26], [0, 26], [-35, 0], [35, 0]]) {
    if (dx === 0) rect(g, cx - 1, cy + dy - 4, 3, 8, gold);
    else rect(g, cx + dx - 4, cy - 1, 8, 3, gold);
  }
  for (const [dx, dy] of [[-27, -19], [27, -19], [-27, 19], [27, 19]]) {
    for (let i = 0; i < 5; i++) put(g, cx + dx + Math.sign(dx) * i, cy + dy + Math.sign(dy) * i, gold);
  }
  for (let y = 0; y < HUD_BUX.h; y++) for (let x = 0; x < HUD_BUX.w; x++) {
    const color = HUD_BUX.cells[y][x];
    if (color) rect(g, 22 + x * 2, 13 + y * 2, 2, 2, color);
  }
  return g;
}

export function DailyCheckInNotice({ onDismiss }: { onDismiss: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useModalStack(dialog);
  const frame = useFrame(3, !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  return <div className="daily-check-in-backdrop" role="presentation" onClick={onDismiss}>
    <div ref={dialog} className="daily-check-in card" role="dialog" aria-modal="true" aria-labelledby="daily-check-in-title" onClick={e => e.stopPropagation()}>
      <CloseButton ref={close} type="button" className="daily-check-in-close" aria-label="Close reward" onClick={onDismiss} />
      <Pixel grid={rewardArt(frame)} scale={3} label="Shining green BUX bill" />
      <strong id="daily-check-in-title">+1 BUX</strong>
      <span>For logging in today</span>
    </div>
  </div>;
}
