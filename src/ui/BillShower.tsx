import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { DOLLAR_BILL } from "../pixel/icons";

export function BillShower() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    const scale = 2;
    const width = Math.ceil(cv.parentElement!.clientWidth / scale);
    const height = Math.ceil(cv.parentElement!.clientHeight / scale);
    cv.width = width;
    cv.height = height;
    cv.style.width = width * scale + "px";
    cv.style.height = height * scale + "px";
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const bill = document.createElement("canvas");
    bill.width = DOLLAR_BILL.w;
    bill.height = DOLLAR_BILL.h;
    const ink = bill.getContext("2d")!;
    DOLLAR_BILL.cells.forEach((row, y) => row.forEach((color, x) => {
      if (color) { ink.fillStyle = color; ink.fillRect(x, y, 1, 1); }
    }));
    const bills = Array.from({ length: 30 }, (_, i) => ({
      x: ((i % 10) + Math.random()) * width / 10,
      delay: Math.floor(i / 10) * 160 + Math.random() * 180,
      duration: 820 + Math.random() * 430,
      phase: Math.random() * Math.PI * 2,
    }));
    const start = performance.now();
    let frame = 0;
    function draw(now: number) {
      const elapsed = now - start;
      ctx!.clearRect(0, 0, width, height);
      if (elapsed >= 1800 || motion.matches) return;
      for (const b of bills) {
        const t = (elapsed - b.delay) / b.duration;
        if (t < 0 || t > 1) continue;
        const x = b.x - bill.width / 2 + 10 * Math.sin(b.phase + t * 7);
        const y = -bill.height + (height + bill.height) * (.6 * t + .4 * t * t);
        ctx!.drawImage(bill, Math.round(x), Math.round(y));
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  // Mount above all sheets, outside their scrolling/clipping containers.
  return createPortal(<canvas ref={ref} className="px bill-shower" aria-hidden="true" />, document.querySelector(".app") ?? document.body);
}
