import { CloseButton } from "./CloseButton";
import { useEffect } from "react";
import type { Grid } from "../pixel/grid";
import { Pixel } from "./Pixel";

/** A small note at the top of the screen after a purchase. It fades on its own or can be dismissed. */
export function ItemToast({ art, name, count, onDismiss }: { art: Grid; name: string; count: number; onDismiss: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDismiss, 3500);
    return () => window.clearTimeout(t);
  }, [onDismiss]);
  return <div className="item-toast card" role="status">
    <Pixel grid={art} scale={3} label={name} />
    <span className="grow">You now have <b>×{count}</b> {name}</span>
    <CloseButton type="button" className="item-toast-close" aria-label="Dismiss" onClick={onDismiss} />
  </div>;
}
