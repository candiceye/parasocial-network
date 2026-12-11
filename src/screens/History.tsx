import { CloseButton } from "../ui/CloseButton";
import { useEffect, useRef, useState } from "react";
import { fetchHistory, type Member, type HistoryEvent } from "../lib/api";
import { DEFAULT_LOOK } from "../pixel/character";
import { healthOf, type Health } from "../../shared/health";
import { headGrid, Pixel, PixelText } from "../ui/Pixel";
import { Sheet } from "./Sheets";
import type { Phase } from "../../shared/time";
import { AVATAR_BG } from "../pixel/phase";
import { historyIcon } from "../pixel/history-icons";

/** What an event's avatar shows: a drain shows the meter it took low, everything else shows the person today. */
function eventHealth(event: HistoryEvent, actor?: Member): Health | null {
  const d = event.detail;
  if (event.kind === "dirty" && d) {
    const level = Number(d.slice(-1));
    return d.startsWith("clean") ? { clean: level, fed: 2, splatted: false } : { clean: 2, fed: level, splatted: false };
  }
  return actor ? healthOf(actor) : null;
}

/** "Mira fed Derek", "Derek is hungry", "Mira checked off Walk the dog (+1 BUX)". */
function EventCopy({ event }: { event: HistoryEvent }) {
  const who = <b>{event.actor_name}</b>;
  const habit = event.habit_name ? <b>{event.habit_name}</b> : null;
  if (event.kind === "undo") return habit ? <>{who} undid {habit} (-1 BUX)</> : <>{who} undid a habit (-1 BUX)</>;
  if (event.kind === "rename") return <>{who} renamed the town to <b>"{event.target_name}"</b></>;
  if (event.kind === "sign") return <>{who} changed the sign to <b>"{event.target_name}"</b></>;
  if (event.kind === "locust") return <>{who} sent locusts at the <b>{event.target_name || "town"}</b></>;
  if (event.kind === "tomato") return <>{who} threw a tomato at <b>{event.target_name || "a friend"}</b></>;
  if (event.kind === "dirty") {
    const says: Record<string, string> = { clean1: "got stinky", clean0: "pooped", fed1: "is hungry", fed0: "is starving" };
    return <>{who} {says[event.detail ?? ""] ?? "got stinky"}</>;
  }
  if (event.detail === "fed") return event.target_name ? <>{who} fed <b>{event.target_name}</b></> : <>{who} ate</>;
  if (event.detail === "clean") return event.target_name ? <>{who} cleaned <b>{event.target_name}</b> up</> : <>{who} cleaned up</>;
  if (event.detail === "bux") return habit ? <>{who} checked off {habit} (+1 BUX)</> : <>{who} earned 1 BUX</>;
  return habit ? <>{who} checked off {habit}</> : <>{who} completed a task</>;
}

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
      <header className="row"><PixelText text="History" /><CloseButton ref={closeButton}  onClick={onClose} /></header>
      <div className="history-scroll" role="region" aria-label="Town activity" tabIndex={0} onScroll={event => {
        const list = event.currentTarget;
        if (next && !loading && !error && list.scrollTop > 0 && list.scrollHeight - list.clientHeight - list.scrollTop <= 12) void load(next);
      }}>
        <ol className="history-list">{events.map(event => {
          const actor = members.find(m => m.id === event.actor_id);
          return (
          <li key={event.id}>
            <Pixel grid={headGrid(actor?.look || event.actor_look || DEFAULT_LOOK, eventHealth(event, actor), AVATAR_BG[phase])} scale={2} label={event.actor_name} />
            <div style={{ flex: 1, minWidth: 0 }}><div className="history-copy"><EventCopy event={event} /></div><time dateTime={event.occurred_at}>{stamp.format(new Date(event.occurred_at))}</time></div>
            <Pixel grid={historyIcon(event.kind, event.detail)} scale={2} style={{ flex: "none" }} />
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
