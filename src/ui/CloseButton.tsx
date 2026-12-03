import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Icon } from "./Pixel";
import { currentSheetInk } from "../pixel/phase";

/** The same compact pixel X used on character cards, with an accessible name. */
export const CloseButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function CloseButton({ className = "", "aria-label": label = "Close", ...props }, ref) {
  return <button {...props} ref={ref} type="button" className={`close-button ${className}`} aria-label={label}>
    <span aria-hidden="true"><Icon name="x" color={currentSheetInk()} /></span>
  </button>;
});

/** The pixel back arrow from the look editor, pinned top left on setup screens. */
export function SetupBack({ onClick }: { onClick: () => void }) {
  return <button type="button" className="close-button setup-back" aria-label="Back" onClick={onClick}>
    <span aria-hidden="true"><Icon name="back" color={currentSheetInk()} /></span>
  </button>;
}
