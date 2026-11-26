import { useEffect, useState } from "react";
/** A calm animation clock: about 5 frames per second. */
export function useFrame(fps = 5, on = true): number {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => { if (!document.hidden) setF(x => x + 1); }, 1000 / fps);
    return () => clearInterval(id);
  }, [fps, on]);
  return f;
}
