import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { drawTown, type TownMember } from "../pixel/town";
import { drawBackdrop } from "../pixel/backdrop";
import { GROWL, HEART, TOMATO } from "../pixel/props";
import { stamp, fromRows } from "../pixel/grid";
import { sfx } from "../lib/sound";
import { Pixel } from "../ui/Pixel";
import type { Member } from "../lib/api";
import type { Phase } from "../../shared/time";
import { MOOD_LABEL, moodFor } from "../../shared/bars";

const SCALE = 2;
const SPLAT = fromRows(["r.....r", "..rrr..", ".rrrrr.", "..rrr..", "r.....r"], { r: "#ed6253" }, "tomato splat");

export function statusChip(m: Member, started: boolean): { text: string; cls: string } {
  if (m.tomatoed) return { text: "Tomatoed", cls: "bad" };
  if (!started) return { text: "Waiting", cls: "wait" };
  if (!m.in_ring) return { text: "Monday", cls: "wait" };
  const mood = moodFor(m.bars);
  return { text: MOOD_LABEL[mood], cls: mood === "fresh" ? "ok" : mood === "hungry" ? "meh" : "bad" };
}

type Reaction = { key: number; memberId: string; growl: boolean };

export function useCharacterReactions() {
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const sequence = useRef(0);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  function reactTo(member: Member) {
    const key = ++sequence.current;
    const growl = !!member.tomatoed || (member.in_ring && member.bars > 0);
    sfx(growl ? "stinky" : "sparkle");
    setReactions(prev => [...prev, { key, memberId: member.id, growl }]);
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setReactions(prev => prev.filter(item => item.key !== key));
    }, 1350);
    timers.current.add(timer);
  }
  return { reactions, reactTo };
}

export function ReactionParticles({ reactions }: { reactions: Reaction[] }) {
  return <span className="reaction-origin">
    {reactions.map(({ key, growl }) => <span key={key} className="character-reaction"
      style={{ left: [0, 12, -12][(key - 1) % 3] }}>
      <Pixel grid={growl ? GROWL[key % 2] : HEART} scale={3} label={growl ? "Growl" : "Happy heart"} />
    </span>)}
  </span>;
}

/** The full-screen pannable town. Pans in whole-cell steps; taps pick a building or character. */
export function TownView({ members, wardId, meId, phase, frame, started, focusId, flight, onTap }: {
  members: Member[]; wardId: string | null; meId: string; phase: Phase; frame: number; started: boolean; focusId: string | null;
  flight?: { target: string; step: number } | null;
  onTap: (id: string) => void;
}) {
  const tm: TownMember[] = useMemo(() => members.filter(m => m.look && (m.in_ring || m.ready)).map(m => ({
    id: m.id, look: m.look!, slot: m.slot, status: m.in_ring ? "in" : "bus", bars: m.bars, tomatoed: m.tomatoed, highlight: m.id === wardId && wardId !== meId,
  })), [members, wardId, meId]);
  const { scene, projectile } = useMemo(() => {
    const airborne = flight && flight.step < 12;
    const residents = airborne ? tm.map(m => m.id === flight.target ? { ...m, tomatoed: false } : m) : tm;
    const scene = drawTown(residents, frame, phase);
    const from = scene.anchors[meId], to = flight && scene.anchors[flight.target];
    if (!flight || !from || !to) return { scene, projectile: null };
    const t = Math.min(1, flight.step / 12);
    const x = Math.round(from.x + (to.x - from.x) * t);
    const y = Math.round(from.y + 20 + (to.y - from.y) * t - 4 * 30 * t * (1 - t));
    const art = airborne ? TOMATO : SPLAT;
    stamp(scene.grid, art, x - Math.floor(art.w / 2), y - Math.floor(art.h / 2));
    return { scene, projectile: { x, y } };
  }, [tm, frame, phase, flight, meId]);
  const { reactions, reactTo } = useCharacterReactions();
  const pendingTap = useRef<string | undefined>(undefined);
  const holdTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ w: 390, h: 760 });
  const [cam, setCam] = useState<{ x: number; y: number } | null>(null); // world offset in cells (negative = scrolled)
  const drag = useRef<{ pointerId: number; id?: string; held: boolean; px: number; py: number; cx: number; cy: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setView({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setView({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const { W, H } = scene.L;
  const clamp = (x: number, y: number) => {
    const vw = Math.floor(view.w / SCALE), vh = Math.floor(view.h / SCALE);
    const minX = Math.min(0, vw - W), minY = Math.min(0, vh - H - 60);
    return { x: Math.round(Math.max(minX - 40, Math.min(40, x))), y: Math.round(Math.max(minY - 20, Math.min(120, y))) };
  };
  // center the camera on the focus person once we know the viewport
  const focusKey = `${focusId}|${W}|${view.w}|${view.h}`;
  const lastFocus = useRef("");
  useEffect(() => {
    if (lastFocus.current === focusKey) return;
    lastFocus.current = focusKey;
    const a = (focusId && scene.anchors[focusId]) || { x: Math.floor(W / 2), y: Math.floor(H / 2) };
    setCam(clamp(Math.floor(view.w / SCALE / 2) - a.x, Math.floor((view.h / SCALE) * 0.42) - a.y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const resting = cam || { x: 0, y: 0 };
  // Follow only when the throw would leave the visible part of the town.
  const c = projectile ? clamp(
    Math.max(18 - projectile.x, Math.min(view.w / SCALE - 18 - projectile.x, resting.x)),
    Math.max(view.h / SCALE * .32 - projectile.y, Math.min(view.h / SCALE * .68 - projectile.y, resting.y))
  ) : resting;
  // layered backdrop (skyline, tree line, park meadow) that drifts slower than the town
  const backdrop = useMemo(() => drawBackdrop(Math.ceil(view.w / SCALE) + 1, Math.ceil(view.h / SCALE) + 1, phase, {
    far: Math.round(c.x * 0.12), mid: Math.round(c.x * 0.22), near: Math.round(c.x * 0.4), y: Math.max(-30, Math.min(30, Math.round(c.y * 0.18))),
  }), [view.w, view.h, phase, c.x, c.y]);
  function pick(e: React.PointerEvent) {
    const rect = box.current!.getBoundingClientRect();
    const gx = Math.floor((e.clientX - rect.left) / SCALE) - c.x, gy = Math.floor((e.clientY - rect.top) / SCALE) - c.y;
    // look a few cells around the tap so small characters are easy to hit
    for (const [ox, oy] of [[0, 0], [0, 2], [2, 0], [-2, 0], [0, -2], [3, 3], [-3, 3], [3, -3], [-3, -3], [0, 5], [0, -5]]) {
      const x = gx + ox, y = gy + oy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const id = scene.grid.own?.[y][x];
      if (!id) continue;
      return { id, character: scene.grid.lay?.[y][x] === "c" };
    }
  }

  function cancel() {
    window.clearTimeout(holdTimer.current);
    drag.current = null;
  }
  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return;
    pendingTap.current = undefined;
    const target = pick(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, id: target?.id, held: false, px: e.clientX, py: e.clientY, cx: c.x, cy: c.y, moved: false };
    const person = target?.character && members.find(m => m.id === target.id);
    if (person) {
      const emit = () => {
        if (!drag.current || drag.current.moved) return;
        drag.current.held = true;
        reactTo(person);
        holdTimer.current = window.setTimeout(emit, 360);
      };
      holdTimer.current = window.setTimeout(emit, 450);
    }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      d.moved = true;
      window.clearTimeout(holdTimer.current);
    }
    if (d.moved) setCam(clamp(d.cx + Math.round(dx / SCALE), d.cy + Math.round(dy / SCALE)));
  }
  function up(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    move(e);
    cancel();
    if (!d.moved && !d.held) pendingTap.current = d.id;
  }
  function interrupted(e: React.PointerEvent) {
    if (drag.current?.pointerId === e.pointerId) cancel();
  }

  const byId = new Map(members.map(m => [m.id, m]));
  return (
    <div className="town" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={interrupted} onLostPointerCapture={interrupted} onContextMenu={e => e.preventDefault()}
      onClick={() => {
        // Let the native touch click land on the map before mounting the sheet.
        const id = pendingTap.current;
        pendingTap.current = undefined;
        if (id) onTap(id);
      }}>
      <div className="backdrop" aria-hidden="true"><Pixel grid={backdrop} scale={SCALE} label="town backdrop" /></div>
      <div className="world" style={{ left: c.x * SCALE, top: c.y * SCALE, width: W * SCALE, height: H * SCALE }}>
        <Pixel grid={scene.grid} scale={SCALE} label="your town" />
        {Object.entries(scene.anchors).map(([id, a]) => {
          const m = byId.get(id); if (!m) return null;
          const chip = statusChip(m, started);
          return (
            <div key={id} className="label" style={{ left: a.x * SCALE, top: (a.y - 1) * SCALE }}>
              <span className={`n ${id === wardId && id !== meId ? "you" : ""}`}>{id === meId ? `${m.name} (you)` : m.name}</span>
              <span className={`st ${chip.cls}`}>{chip.text}</span>
              <ReactionParticles reactions={reactions.filter(r => r.memberId === id)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
