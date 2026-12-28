/* Character health: two meters, Clean and Fed, each 0 to 3 (more is better).
   Pure rules only, so the app, the server and the tests share one source of truth.
   Mirrored by the SQL functions pn_habit_effect, pn_after_habit, pn_after_drain,
   pn_can_throw and pn_after_throw (tests/health_local.py proves they agree).

   - A new game starts at 2/2; later Monday resets start at 3/3.
   - Every game day boundary (3am Pacific) each meter drops by 1, minimum 0.
   - New habits earn 1 BUX. Food/Soap cost 1 BUX and raise Fed/Clean by 1.
     Legacy habitEffect/applyHabit remain for old-log parity and care meter math.
   - Undo (from the menu on a checked habit) takes the habit's meter point back (minimum 0),
     takes back any BUX that habit earned, and charges 1 BUX. The balance may go negative.
     It never brings a splat back. Mirrored by pn_after_undo.
   - A tomato lowers Clean by 1 and leaves a splat. It cannot be thrown at someone
     with Clean 0 or an existing splat. The splat clears when Clean next goes up
     (Soap is used) or at the Monday reset. */
export const MAX_METER = 3;

export type Meter = "clean" | "fed";
export interface Health { clean: number; fed: number; splatted: boolean }

export const FULL_HEALTH: Health = { clean: 3, fed: 3, splatted: false };

export type HabitEffect = { kind: "choose" } | { kind: "meter"; meter: Meter } | { kind: "bux" };

/** Historical pre-care09 habit behavior, retained for migration parity. */
export function habitEffect(h: Health): HabitEffect {
  const cleanFull = h.clean >= MAX_METER, fedFull = h.fed >= MAX_METER;
  if (cleanFull && fedFull) return { kind: "bux" };
  if (cleanFull) return { kind: "meter", meter: "fed" };
  if (fedFull) return { kind: "meter", meter: "clean" };
  return { kind: "choose" };
}

/** The meter the person should probably pick: the lower one (Clean wins a tie). */
export function suggestedMeter(h: Health): Meter {
  return h.fed < h.clean ? "fed" : "clean";
}

export function applyHabit(h: Health, meter: Meter): Health {
  if (h[meter] >= MAX_METER) throw new Error(`${meter} is already full`);
  return {
    clean: h.clean + (meter === "clean" ? 1 : 0),
    fed: h.fed + (meter === "fed" ? 1 : 0),
    splatted: meter === "clean" ? false : h.splatted,
  };
}

/** An undone habit costs this many BUX. The balance may go below zero. */
export const UNDO_COST = 1;

/** Take back a habit's meter point (minimum 0). A splat is never restored or created by an undo. */
export function undoHabit(h: Health, meter: Meter | null): Health {
  if (!meter) return h;
  return { ...h, [meter]: Math.max(0, h[meter] - 1) };
}

/** `days` game day boundaries pass. Splats stay. */
export function drain(h: Health, days = 1): Health {
  return { clean: Math.max(0, h.clean - days), fed: Math.max(0, h.fed - days), splatted: h.splatted };
}

export const canThrowTomato = (h: Health) => h.clean > 0 && !h.splatted;

export function throwTomato(h: Health): Health {
  if (!canThrowTomato(h)) throw new Error("this character cannot be tomatoed");
  return { clean: h.clean - 1, fed: h.fed, splatted: true };
}

export const isShiny = (h: Health) => h.clean >= MAX_METER && h.fed >= MAX_METER && !h.splatted;

/* ---------- How health looks ---------- */
export type Face = "grin" | "happy" | "smile" | "flat" | "frown";   // grin is the shiny face
export type Dirt = "sparkle" | "none" | "stink" | "poop";
export interface Appearance { face: Face; dirt: Dirt; shiny: boolean; splat: boolean }

const FACES: Face[] = ["frown", "flat", "smile", "happy"];
const DIRTS: Dirt[] = ["poop", "stink", "none", "sparkle"];

/** Fed picks the face, Clean picks the dirt, both full is shiny. People without meters look content. */
export function appearance(h: Health | null | undefined): Appearance {
  if (!h) return { face: "smile", dirt: "none", shiny: false, splat: false };
  const shiny = isShiny(h);
  return { face: shiny ? "grin" : FACES[clampMeter(h.fed)], dirt: DIRTS[clampMeter(h.clean)], shiny, splat: h.splatted };
}
const clampMeter = (n: number) => Math.max(0, Math.min(MAX_METER, Math.round(n)));

/** Health from a town row. Null when the person is not in this week's ring. */
export function healthOf(m: { in_ring: boolean; clean: number | null; fed: number | null; tomatoed: boolean }): Health | null {
  return m.in_ring && m.clean !== null && m.fed !== null ? { clean: m.clean, fed: m.fed, splatted: m.tomatoed } : null;
}

export interface Chip { text: string; cls: "ok" | "meh" | "bad" }
/** The status label. Splatted and shiny win. Otherwise the lower meter is the problem (Clean on a tie). */
export function statusChip(h: Health): Chip {
  if (h.splatted) return { text: "Tomatoed", cls: "bad" };
  if (isShiny(h)) return { text: "Shiny", cls: "ok" };
  const lowest = Math.min(h.clean, h.fed);
  if (lowest >= 2) return { text: "Fine", cls: "ok" };
  if (h.clean <= h.fed) return h.clean === 0 ? { text: "Pooped", cls: "bad" } : { text: "Stinky", cls: "meh" };
  return h.fed === 0 ? { text: "Starving", cls: "bad" } : { text: "Hungry", cls: "meh" };
}

/** How each status reads in a sentence: about someone else ("Ana is stinky"), and about you ("You are stinky"). */
export const STATUS_SAYS: Record<string, [string, string]> = {
  Pooped: ["pooped", "pooped"], Stinky: ["is stinky", "are stinky"], Starving: ["is starving", "are starving"], Hungry: ["is hungry", "are hungry"],
  Fine: ["is doing fine", "are doing fine"], Shiny: ["is shiny", "are shiny"], Tomatoed: ["got tomatoed", "got tomatoed"],
};

/* ---------- Drain alerts (push notifications) ---------- */
export interface MeterAlert { meter: Meter; level: 0 | 1 }

/** Meters that a drain just took to 1 or to 0. Clean is listed first. */
export function drainAlerts(before: Health, after: Health): MeterAlert[] {
  const out: MeterAlert[] = [];
  for (const meter of ["clean", "fed"] as const) {
    if (after[meter] < before[meter] && after[meter] <= 1) out.push({ meter, level: after[meter] as 0 | 1 });
  }
  return out;
}
