import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEventHandler, type ReactNode } from "react";
import { cloudGrid, platformGrid, HUD } from "../pixel/hud";
import { Pixel } from "./Pixel";
import type { Phase } from "../../shared/time";

/** A box whose background is pixel art drawn to fit it (a cloud or a platform), or a plain translucent block with stepped (pixel) corners. The children sit on top. */
export function PixelPanel({ kind, phase, as = "div", className = "", style, onClick, label, children }: {
  kind: "cloud" | "platform" | "block"; phase: Phase; as?: "div" | "button"; className?: string; style?: CSSProperties;
  onClick?: MouseEventHandler; label?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    const ro = new ResizeObserver(measure); ro.observe(el); measure();
    return () => ro.disconnect();
  }, []);
  const cw = Math.ceil(size.w / 2), ch = Math.ceil(size.h / 2);
  const grid = useMemo(() => kind !== "block" && cw > 8 && ch > 8 ? (kind === "cloud" ? cloudGrid(cw, ch, HUD[phase]) : platformGrid(cw, ch, HUD[phase])) : null, [kind, phase, cw, ch]);
  const Tag = as as "div";
  return (
    <Tag ref={ref as React.RefObject<HTMLDivElement>} className={`pixel-panel ${kind} ${className}`} style={{ color: HUD[phase].ink, ...({ "--ink": HUD[phase].ink, "--ink2": HUD[phase].ink2, "--block-bg": HUD[phase].block } as CSSProperties), ...style }}
      onClick={onClick} aria-label={label} {...(as === "button" ? { type: "button" } : {})}>
      {grid && <Pixel grid={grid} scale={2} className="pp-bg" />}
      <span className="pp-body">{children}</span>
    </Tag>
  );
}
