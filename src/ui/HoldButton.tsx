import { useEffect, useRef, useState } from "react";

/** Hold with a pointer, Space or Enter. Releasing early cancels the action. */
export function HoldButton({ children, disabled = false, onComplete }: {
  children: React.ReactNode; disabled?: boolean; onComplete: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const complete = useRef(onComplete);
  complete.current = onComplete;
  function cancel() {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    setProgress(0);
    fired.current = false;
  }
  function begin() {
    if (disabled || timer.current !== null || fired.current) return;
    const started = performance.now();
    timer.current = window.setInterval(() => {
      const fraction = Math.min(1, (performance.now() - started) / 1000);
      setProgress(fraction);
      if (fraction < 1) return;
      window.clearInterval(timer.current!);
      timer.current = null;
      fired.current = true;
      complete.current();
    }, 40);
  }
  useEffect(() => { if (disabled) cancel(); }, [disabled]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) cancel(); };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      if (timer.current !== null) window.clearInterval(timer.current);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  return <button type="button" className={`btn hold-button${disabled ? "" : " ghost"}`} disabled={disabled}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0 || disabled) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      begin();
    }}
    onPointerMove={e => {
      const b = e.currentTarget.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) cancel();
    }}
    onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
    onContextMenu={e => e.preventDefault()}
    onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) begin(); } }}
    onKeyUp={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); cancel(); } }}>
    <span className="hold-button-fill" aria-hidden="true" style={{ width: `${Math.floor(progress * 100)}%` }} />
    <span className="hold-button-label">{children}</span>
  </button>;
}
