import { useEffect, useRef, useState } from "react";
import { fetchHistory, type Member, type HistoryEvent } from "../lib/api";
import { DEFAULT_LOOK } from "../pixel/character";
import { headGrid, Pixel, PixelText } from "../ui/Pixel";
import { Sheet } from "./Sheets";
import type { Phase } from "../../shared/time";
import { AVATAR_BG } from "../pixel/phase";

const stamp = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function History({ members, phase, onClose }: { members: Member[]; phase: Phase; onClose: () => void }) {
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const generation = useRef(0);
  const closeButton = useRef<HTMLButtonElement>(null);

  async function load(before?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    const current = generation.current;
    setLoading(true);
    setError("");
    try {
      const page = await fetchHistory(before);
      if (current !== generation.current) return;
      setEvents(previous => before ? [...previous, ...page.events] : page.events);
      setNext(page.nextCursor);
    } catch {
      if (current === generation.current) setError("History couldn’t load.");
    } finally {
      if (current === generation.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    void load();
    return () => {
      generation.current++;
      inFlight.current = false;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <Sheet label="History" onClose={onClose} className="sheet card history-sheet" aria-modal="true"
      onKeyDown={event => {
        if (event.key === "Escape") onClose();
        if (event.key !== "Tab") return;
        const nodes = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]');
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }}>
      <header className="row"><PixelText text="History" /><button ref={closeButton} className="x" onClick={onClose}>Close</button></header>
      <div className="history-scroll" role="region" aria-label="Town activity" tabIndex={0} onScroll={event => {
        const list = event.currentTarget;
        if (next && !loading && !error && list.scrollTop > 0 && list.scrollHeight - list.clientHeight - list.scrollTop <= 12) void load(next);
      }}>
        <ol className="history-list">{events.map(event => {
          const actor = members.find(m => m.id === event.actor_id);
          return (
          <li key={event.id}>
            <Pixel grid={headGrid(actor?.look || event.actor_look || DEFAULT_LOOK, actor ?? { bars: event.kind === "dirty" ? 1 : 0 }, AVATAR_BG[phase])} scale={2} label={event.actor_name} />
            <div><div className="history-copy"><b>{event.actor_name}</b>{" "}
              {event.kind === "task" ? "completed a task" : event.kind === "dirty" ? "became dirty" : <>threw a tomato at <b>{event.target_name || "a friend"}</b></>}
            </div><time dateTime={event.occurred_at}>{stamp.format(new Date(event.occurred_at))}</time></div>
          </li>
        )})}</ol>
        {loading && <p role="status" className="sub2">Loading history…</p>}
        {error && <div role="alert" className="row sub2">{error}<button className="linkbtn" onClick={() => load(next ?? undefined)}>Try again</button></div>}
        {!loading && !error && events.length === 0 && <p className="sub2">No town activity yet.</p>}
        {!loading && !error && next && <button className="btn ghost small" onClick={() => load(next)}>Load more</button>}
      </div>
    </Sheet>
  );
}
