import { useEffect, useRef, useState } from "react";

/** How long the hold takes, and how far a thumb may roll or slide during it before it counts as letting go. */
export const HOLD_MS = 650, HOLD_SLOP = 32;

/** A deliberate task check. Haptics are optional and never gate completion. */
export function HoldTaskButton({ children, label, disabled = false, onComplete }: {
  children: React.ReactNode; label: string; disabled?: boolean; onComplete: () => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const timer = useRef<number | null>(null);
  const active = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const current = useRef({ disabled, onComplete });
  current.current = { disabled, onComplete };
  function vibrate(duration: number) {
    try { navigator.vibrate?.(duration); } catch { /* Unsupported or disallowed by this device. */ }
  }
  function stop() {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    if (active.current) vibrate(0);
    active.current = false;
    origin.current = null;
  }
  function cancel() { stop(); setProgress(null); }
  function begin() {
    if (current.current.disabled || active.current) return;
    active.current = true;
    setProgress(0);
    const started = performance.now();
    let pulse = 0;
    vibrate(8);
    timer.current = window.setInterval(() => {
      if (current.current.disabled) { cancel(); return; }
      const fraction = Math.min(1, (performance.now() - started) / HOLD_MS);
      setProgress(fraction);
      // Short, increasingly close pulses, rather than continuous vibration.
      const thresholds = [0.3, 0.55, 0.75, 0.9];
      if (pulse < thresholds.length && fraction >= thresholds[pulse]) vibrate(10 + pulse++ * 3);
      if (fraction < 1) return;
      window.clearInterval(timer.current!);
      timer.current = null;
      vibrate(0);
      // Remain active until release, so a held key or pointer cannot submit twice.
      current.current.onComplete();
    }, 25);
  }
  useEffect(() => { if (disabled) cancel(); }, [disabled]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) cancel(); };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      stop();
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  return <button type="button" className="card hrow member-task-check" disabled={disabled}
    aria-label={`${label}, hold to complete task`} data-holding={progress !== null || undefined}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0 || disabled) return;
      e.stopPropagation(); // This gesture must not also swipe to another resident.
      origin.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
      begin();
    }}
    onPointerMove={e => {
      // A held thumb rolls and drifts, often past the edge of a short row. Only a real slide away lets go.
      if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > HOLD_SLOP) cancel();
    }}
    onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
    onClick={e => e.preventDefault()} onContextMenu={e => e.preventDefault()}
    onKeyDown={e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) begin(); }
    }}
    onKeyUp={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); cancel(); } }}>
    <span className="member-task-fill" aria-hidden="true" style={{ width: `${Math.floor((progress ?? 0) * 100)}%` }} />
    {children}
    <span className="member-task-hold" data-hint={progress === null && !disabled || undefined} aria-hidden="true">{progress !== null || !disabled ? "HOLD" : ""}</span>
  </button>;
}
