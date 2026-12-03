import { useEffect, useMemo, useRef, useState } from "react";
import { phaseForHour, type Phase } from "../../shared/time";
import { drawEntrySkyline } from "../pixel/backdrop";
import { PHASES } from "../pixel/phase";
import { Pixel } from "./Pixel";
import { useFrame } from "./useFrame";
import { setMusicPhase } from "../lib/sound";

/** A quiet piece of the same skyline used behind the town, without the meadow or town props. */
export function EntrySkyline() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(195);
  const [phase, setPhase] = useState<Phase>(() => phaseForHour(new Date().getHours()));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = useFrame(2, !reducedMotion);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resize = () => setWidth(Math.max(1, Math.floor(el.clientWidth / 2)));
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const update = () => {
      const next = phaseForHour(new Date().getHours());
      setPhase(next);
      setMusicPhase(next);
      document.documentElement.dataset.phase = next;
      document.documentElement.style.setProperty("--town-sky", PHASES[next].sky);
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", PHASES[next].sky);
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const grid = useMemo(() => drawEntrySkyline(width, 130, phase, frame), [width, phase, frame]);
  return <div className="entry-skyline" ref={box} aria-hidden="true"><Pixel grid={grid} scale={2} label="Distant city skyline" /></div>;
}
