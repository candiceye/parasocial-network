import { useLayoutEffect, type RefObject } from "react";

// Shared by sheets and custom dialogs, including dialogs rendered through portals.
const layers = new Set<HTMLElement>();
function resizeLayers() {
  let below: HTMLElement | undefined;
  for (const modal of layers) {
    if (!modal.isConnected || !modal.getClientRects().length) continue;
    if (below) {
      const base = below.getBoundingClientRect();
      const container = modal.offsetParent as HTMLElement | null;
      const origin = container ? container.getBoundingClientRect().left + container.clientLeft : 0;
      const available = container?.clientWidth ?? document.documentElement.clientWidth;
      const left = Math.max(4, Math.round(base.left - origin - 4));
      const right = Math.min(available - 4, Math.round(base.right - origin + 4));
      modal.dataset.stackedModal = "true";
      modal.style.setProperty("--stack-left", `${left}px`);
      modal.style.setProperty("--stack-width", `${right - left}px`);
    } else {
      delete modal.dataset.stackedModal;
      modal.style.removeProperty("--stack-left");
      modal.style.removeProperty("--stack-width");
    }
    below = modal;
  }
}
export function useModalStack(ref: RefObject<HTMLElement | null>, enabled = true) {
  useLayoutEffect(() => {
    const modal = ref.current;
    if (!enabled || !modal) return;
    layers.add(modal);
    resizeLayers();
    const observer = new ResizeObserver(resizeLayers);
    for (const layer of layers) observer.observe(layer);
    if (modal.offsetParent) observer.observe(modal.offsetParent);
    window.addEventListener("resize", resizeLayers);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resizeLayers);
      layers.delete(modal);
      resizeLayers();
    };
  }, [ref, enabled]);
}
