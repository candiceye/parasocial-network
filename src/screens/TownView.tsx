import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { APEX_CUT, alongRoute, drawTown, routeLength, walkRoute, type TownMember } from "../pixel/town";
import { drawBackdrop, meadowLine } from "../pixel/backdrop";
import { GROWL, HEART, TOMATO } from "../pixel/props";
import { stamp, fromRows } from "../pixel/grid";
import { sfx } from "../lib/sound";
import { Pixel } from "../ui/Pixel";
import type { Member } from "../lib/api";
import type { Phase } from "../../shared/time";
import { healthOf, statusChip as healthChip } from "../../shared/health";

/** Walk-over tomato throw, in 80 ms steps: walk, wind up, splat, linger. */
export const THROW_WALK = 24;
/** Walk steps (80 ms each) for a throw: a steady stroll, so longer routes take longer. */
export function throwWalkSteps(members: Pick<Member, "id" | "slot" | "in_ring" | "look">[], meId: string, targetId: string) {
  const me = members.find(m => m.id === meId), them = members.find(m => m.id === targetId);
  if (!me?.in_ring || !them?.in_ring || me.id === them.id) return THROW_WALK;
  const others = members.filter(m => m.in_ring && m.look && m.id !== me.id && m.id !== them.id).map(m => m.slot);
  return Math.max(16, Math.min(64, Math.ceil(routeLength(walkRoute(me.slot, them.slot, others)) / 0.11)));
}
export const throwHit = (walk: number) => walk + 5, throwEnd = (walk: number) => walk + 16;
const SPLAT = fromRows(["r.....r", "..rrr..", ".rrrrr.", "..rrr..", "r.....r"], { r: "#ed6253" }, "tomato splat");

/** The status label. `hideSplat` leaves "Tomatoed" out (the ward platform shows the splat on the portrait instead). */
export function statusChip(m: Member, started: boolean, hideSplat = false): { text: string; cls: string } {
  if (!started) return { text: "Waiting", cls: "wait" };
  const health = healthOf(m);
  if (!health) return { text: "Monday", cls: "wait" };
  return healthChip(hideSplat ? { ...health, splatted: false } : health);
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
    const health = healthOf(member);
    const growl = !!health && (health.splatted || Math.min(health.clean, health.fed) <= 1);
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
export const SIGN_TAP = "__sign";

export function TownView({ members, wardId, meId, phase, frame, focusId, flight, locusts, welfare, billboard, onTap, onSignTap }: {
  /** Caretakers the welfare dogs are visiting. Tapping a dog calls onTap with WELFARE_TAP + their id. */
  welfare?: string[] | null;
  /** Residents hit by today's swarm, and the swarm's step while it is still flying through. */
  locusts?: { ids: string[]; step?: number } | null;
  members: Member[]; wardId: string | null; meId: string; phase: Phase; frame: number; started: boolean; focusId: string | null;
  billboard?: string | null;
  flight?: { target: string; step: number; walk?: number } | null;
  /** `home` is true when the tap landed on their building rather than on the person. */
  onTap: (id: string, home: boolean) => void;
  onSignTap?: () => void;
}) {
  const tm: TownMember[] = useMemo(() => members.filter(m => m.look && (m.in_ring || m.ready)).map(m => ({
    id: m.id, look: m.look!, slot: m.slot, status: m.in_ring ? "in" : "bus", health: healthOf(m), highlight: m.id === wardId && wardId !== meId,
  })), [members, wardId, meId]);
  const { scene, projectile, walking } = useMemo(() => {
    const thrower = tm.find(m => m.id === meId), victim = flight && tm.find(m => m.id === flight.target);
    // Walk over along the sidewalk when both live on the block; the bus stop keeps the old lob.
    if (flight && thrower?.status === "in" && victim?.status === "in" && thrower.id !== victim.id) {
      const s = flight.step, walk = flight.walk ?? THROW_WALK, hit = throwHit(walk);
      const route = walkRoute(thrower.slot, victim.slot, tm.filter(m => m.status === "in" && m.id !== thrower.id && m.id !== victim.id).map(m => m.slot));
      const at = s < walk ? alongRoute(route, s / (walk - 1)) : route[route.length - 1];
      const residents = tm.map(m => m.id === meId ? { ...m, at, carry: s < walk ? "hand" as const : s < hit ? "up" as const : undefined, stepUp: s < walk && s % 4 < 2 }
        : m.id === victim.id && s < hit && m.health ? { ...m, health: { ...m.health, splatted: false } } : m);
      const scene = drawTown(residents, frame, phase, billboard || "YOUR TOWN YOUR WORDS", "lady", { busStop: "v2", locusts: locusts ?? undefined, welfare: welfare ?? undefined });
      const me = scene.anchors[meId], them = scene.anchors[victim.id];
      if (s >= hit && s < hit + 6) stamp(scene.grid, SPLAT, them.x - 3, them.y + 10);
      const focus = s < walk ? { x: me.x, y: me.y + 20 } : { x: Math.round((me.x + them.x) / 2), y: Math.round((me.y + them.y) / 2) + 20 };
      return { scene, projectile: focus, walking: true };
    }
    const airborne = flight && flight.step < 12;
    const residents = airborne ? tm.map(m => m.id === flight.target && m.health ? { ...m, health: { ...m.health, splatted: false } } : m) : tm;
    const scene = drawTown(residents, frame, phase, billboard || "YOUR TOWN YOUR WORDS", "lady", { busStop: "v2", locusts: locusts ?? undefined, welfare: welfare ?? undefined });
    const from = scene.anchors[meId], to = flight && scene.anchors[flight.target];
    if (!flight || !from || !to) return { scene, projectile: null, walking: false };
    const t = Math.min(1, flight.step / 12);
    const x = Math.round(from.x + (to.x - from.x) * t);
    const y = Math.round(from.y + 20 + (to.y - from.y) * t - 4 * 30 * t * (1 - t));
    const art = airborne ? TOMATO : SPLAT;
    stamp(scene.grid, art, x - Math.floor(art.w / 2), y - Math.floor(art.h / 2));
    return { scene, projectile: { x, y }, walking: false };
  }, [tm, frame, phase, flight, meId, billboard, locusts, welfare]);
  const { reactions, reactTo } = useCharacterReactions();
  const pendingTap = useRef<{ id: string; character: boolean } | undefined>(undefined);
  const holdTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ w: 390, h: 760 });
  // Enlarge only in whole pixels when both dimensions have room.
  const scale = Math.min(4, Math.max(2, Math.floor(Math.min(view.w / 400, view.h / 300))));
  const [cam, setCam] = useState<{ x: number; y: number } | null>(null); // world offset in cells (negative = scrolled)
  const drag = useRef<{ pointerId: number; id?: string; character?: boolean; held: boolean; px: number; py: number; cx: number; cy: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setView({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setView({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const { W, H } = scene.L;
  // Camera y at which the town's flat back edge sits on the meadow line under the backdrop's
  // trees (backdrop.ts meadowLine). Dragging further
  // up lifts the backdrop with the town, so the edge never rides over the skyline.
  const treeLine = meadowLine(Math.ceil(view.h / scale) + 1) - scene.L.OY - APEX_CUT;
  const clamp = (x: number, y: number) => {
    const vw = Math.floor(view.w / scale), vh = Math.floor(view.h / scale);
    const minX = Math.min(0, vw - W), maxX = Math.max(0, vw - W), minY = Math.min(0, vh - H - 60);
    return { x: Math.round(Math.max(minX - 40, Math.min(maxX + 40, x))), y: Math.round(Math.max(minY - 20, Math.min(Math.max(120, treeLine), y))) };
  };
  // center the camera on the focus person once we know the viewport
  const focusKey = `${focusId}|${W}|${view.w}|${view.h}`;
  const lastFocus = useRef("");
  useEffect(() => {
    if (lastFocus.current === focusKey) return;
    lastFocus.current = focusKey;
    const a = (focusId && scene.anchors[focusId]) || { x: Math.floor(W / 2), y: Math.floor(H / 2) };
    const vh = Math.ceil(view.h / scale) + 1;
    // Keep the flat back edge below the city tree line on initial focus.
    // This is framing only; dragging still moves the whole town freely.
    const belowCity = meadowLine(vh) - scene.L.OY - APEX_CUT;
    const focusX = view.w / scale >= W || Math.abs(a.x - scene.L.OX) <= 80 ? scene.L.OX : a.x;
    setCam(clamp(Math.floor(view.w / scale / 2) - focusX, Math.max(belowCity, Math.floor((view.h / scale) * 0.42) - a.y)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const resting = cam || { x: 0, y: 0 };
  // A walk-over throw pans to the thrower over the first few steps, then follows them.
  const follow = projectile && walking ? clamp(Math.floor(view.w / scale / 2) - projectile.x, Math.floor(view.h / scale * .5) - projectile.y) : null;
  const panIn = Math.min(1, (flight?.step ?? 0) / 5);
  const lastFollow = useRef<{ x: number; y: number } | null>(null);
  if (follow) lastFollow.current = follow;
  // When the throw ends, stay where it finished instead of snapping back.
  useEffect(() => { if (!flight && lastFollow.current) { setCam(lastFollow.current); lastFollow.current = null; } }, [flight]);
  // Follow only when the throw would leave the visible part of the town.
  const c = follow ? { x: Math.round(resting.x + (follow.x - resting.x) * panIn), y: Math.round(resting.y + (follow.y - resting.y) * panIn) } : projectile ? clamp(
    Math.max(18 - projectile.x, Math.min(view.w / scale - 18 - projectile.x, resting.x)),
    Math.max(view.h / scale * .32 - projectile.y, Math.min(view.h / scale * .68 - projectile.y, resting.y))
  ) : resting;
  // layered backdrop: sky and stars never move, the skyline barely moves, the ground moves with the town
  const tick = Math.floor(frame / 6);
  const lift = Math.min(0, c.y - treeLine);
  const backdrop = useMemo(() => drawBackdrop(Math.ceil(view.w / scale) + 1, Math.ceil(view.h / scale) + 1, phase, { x: c.x, y: c.y }, tick, "sf", lift, frame),
    [view.w, view.h, scale, phase, c.x, c.y, tick, lift, frame]);
  function pick(e: React.PointerEvent) {
    const rect = box.current!.getBoundingClientRect();
    const gx = Math.floor((e.clientX - rect.left) / scale) - c.x, gy = Math.floor((e.clientY - rect.top) / scale) - c.y;
    // A wall plaque shares the house silhouette but has its own exact hit cells.
    // Only direct plaque taps open it; nearby house/character taps keep their targets.
    if (onSignTap && scene.grid.own?.[gy]?.[gx] === SIGN_TAP) return { id: SIGN_TAP, character: false };
    for (const [ox, oy] of [[0, 0], [0, 2], [2, 0], [-2, 0], [0, -2], [3, 3], [-3, 3], [3, -3], [-3, -3], [0, 5], [0, -5]]) {
      const x = gx + ox, y = gy + oy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const id = scene.grid.own?.[y][x];
      if (!id || id === SIGN_TAP) continue;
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
    drag.current = { pointerId: e.pointerId, id: target?.id, character: target?.character, held: false, px: e.clientX, py: e.clientY, cx: c.x, cy: c.y, moved: false };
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
    if (d.moved) setCam(clamp(d.cx + Math.round(dx / scale), d.cy + Math.round(dy / scale)));
  }
  function up(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    move(e);
    cancel();
    if (!d.moved && !d.held) pendingTap.current = d.id ? { id: d.id, character: !!d.character } : undefined;
  }
  function interrupted(e: React.PointerEvent) {
    if (drag.current?.pointerId === e.pointerId) cancel();
  }

  const byId = new Map(members.map(m => [m.id, m]));
  return (
    <div className="town" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={interrupted} onLostPointerCapture={interrupted} onContextMenu={e => e.preventDefault()}
      onClick={() => {
        // Let the native touch click land on the map before mounting the sheet.
        const tap = pendingTap.current;
        pendingTap.current = undefined;
        if (tap?.id === SIGN_TAP) onSignTap?.();
        else if (tap) onTap(tap.id, !tap.character);
      }}>
      <div className="backdrop" aria-hidden="true"><Pixel grid={backdrop} scale={scale} label="town backdrop" /></div>
      <div className="world" style={{ left: c.x * scale, top: c.y * scale, width: W * scale, height: H * scale }}>
        <Pixel grid={scene.grid} scale={scale} label="your town" />
        {Object.entries(scene.anchors).map(([id, a]) => {
          const m = byId.get(id); if (!m) return null;
          return (
            <div key={id} className="label" style={{ left: a.x * scale, top: (a.y - 1 - (a.lift ?? 0) + (scene.sign?.hostId === id ? 3 : 0)) * scale }}>
              <span className={`n ${id === wardId && id !== meId ? "you" : ""}`}>{m.name}</span>
              <ReactionParticles reactions={reactions.filter(r => r.memberId === id)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
