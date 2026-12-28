import { CloseButton } from "../ui/CloseButton";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { switchTown, type TownData } from "../lib/api";
import { sfx } from "../lib/sound";
import { Sheet } from "./Sheets";
import { PixelText } from "../ui/Pixel";

/** Open the selected town setup flow without leaving the current town. */
export function openAddTown(mode: "join" | "create" = "join") { window.dispatchEvent(new CustomEvent("pn:add-town", { detail: mode })); }

/** Keep other towns out of current-town settings until the player opens this picker.
    `standalone` shows only the picker, already open: the town name on the home screen opens it this way. */
export function TownSwitcher({ town, onSwitched, compact, standalone, onClose }: { town: TownData; onSwitched: () => void; compact?: boolean; standalone?: boolean; onClose?: () => void }) {
  const towns = town.towns?.length ? town.towns : town.group ? [{ ...town.group, selected: true }] : [];
  const [open, setOpenState] = useState(!!standalone);
  const setOpen = (next: boolean) => { setOpenState(next); if (!next) onClose?.(); };
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const locked = useRef(false);
  useEffect(() => {
    if (!open) return;
    const screen = trigger.current?.closest<HTMLElement>(".screen");
    const wasInert = screen?.inert;
    if (screen) screen.inert = true;
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (screen) screen.inert = wasInert ?? false;
      trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);
  function close() { if (!locked.current) setOpen(false); }
  async function pick(id: string) {
    if (locked.current) return;
    if (id === town.group?.id) { close(); return; }
    locked.current = true; setBusy(id); setErr("");
    try { await switchTown(id); sfx("tap"); setOpen(false); onSwitched(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not switch towns. Try again."); }
    finally { locked.current = false; setBusy(null); }
  }
  function addTown(mode: "join" | "create") { setOpen(false); sfx("tap"); openAddTown(mode); }
  return <>
    {!standalone && <button ref={trigger} type="button" className={compact ? "linkbtn switch-towns-compact" : "btn ghost switch-towns-trigger"} aria-haspopup="dialog"
      onClick={() => { setErr(""); setOpen(true); }}>Switch towns</button>}
    {open && createPortal(<div className="town-switcher-layer follow-time">
      <Sheet label="Switch towns" className="sheet card sheet-mid town-switcher" aria-modal="true" onClose={close}
        onKeyDown={event => {
          if (event.key === "Escape") { event.stopPropagation(); close(); }
          if (event.key !== "Tab") return;
          const nodes = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
          const first = nodes[0], last = nodes[nodes.length - 1];
          if (!first) { event.preventDefault(); return; }
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}>
        <header className="row"><div className="grow"><PixelText text="Your towns" scales={[2]} /></div>
          <CloseButton ref={closeButton} type="button"  aria-label="Close town switcher" disabled={!!busy} onClick={close} /></header>
        <div className="town-list">
          {towns.map(t => <button key={t.id} type="button" className={`town-row ${t.id === town.group?.id ? "on" : ""}`}
            aria-current={t.id === town.group?.id || undefined} disabled={!!busy} onClick={() => void pick(t.id)}>
            <span className="grow town-row-name">{t.name}{t.id === town.group?.id && <small className="sub2">Here now</small>}</span>
            <span className="town-row-go">{busy === t.id ? "Going…" : "GO"}</span>
          </button>)}
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        <button type="button" className="btn small ghost" disabled={!!busy} onClick={() => addTown("join")}>Join another town</button>
        <button type="button" className="btn small ghost" disabled={!!busy} onClick={() => addTown("create")}>Start another town</button>
      </Sheet>
    </div>, document.querySelector(".app") ?? document.body)}
  </>;
}
