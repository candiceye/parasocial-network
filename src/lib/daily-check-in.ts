export interface CheckInResult {
  user_id: string; day: string; awarded: boolean;
  status: "awarded" | "already_claimed" | "stale";
  /** The original receipt balance, not necessarily the current balance. */
  dollars?: number;
}
interface SavedCheckIn { completedDay?: string; pending?: { day: string; id: string } }
interface Dependencies {
  claim: (actor: string, day: string, requestId: string) => Promise<CheckInResult>;
  storage: Pick<Storage, "getItem" | "setItem">;
  uuid: () => string;
  now?: () => number;
}

/** Local state reduces traffic and remembers uncertain requests. Only SQL grants BUX. */
export function createDailyCheckIn({ claim, storage, uuid, now = Date.now }: Dependencies) {
  const memory = new Map<string, SavedCheckIn>();
  const busy = new Set<string>();
  const retryAfter = new Map<string, number>();
  const key = (actor: string) => `pn.daily-check-in.${actor}`;
  function read(actor: string): SavedCheckIn {
    try {
      const saved = JSON.parse(storage.getItem(key(actor)) || "null");
      if (saved && typeof saved === "object") {
        const validDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
        return {
          completedDay: validDay(saved.completedDay) ? saved.completedDay : undefined,
          pending: validDay(saved.pending?.day) && typeof saved.pending?.id === "string"
            && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.pending.id) ? saved.pending : undefined,
        };
      }
    } catch { /* Private browsing and unavailable storage fall back to memory. */ }
    return memory.get(actor) || {};
  }
  function write(actor: string, value: SavedCheckIn) {
    memory.set(actor, value);
    try { storage.setItem(key(actor), JSON.stringify(value)); } catch { /* Best effort only. */ }
  }
  return async (actor: string, today: string, isCurrent: () => boolean): Promise<{ notice: boolean; refresh: boolean }> => {
    const outcome = { notice: false, refresh: false };
    if (busy.has(actor) || (retryAfter.get(actor) || 0) > now() || !isCurrent()) return outcome;
    busy.add(actor);
    try {
      let saved = read(actor);
      // Resolve yesterday's uncertain request with its original day before today's claim.
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!isCurrent() || (!saved.pending && saved.completedDay === today)) break;
        const pending = saved.pending || { day: today, id: uuid() };
        write(actor, { ...saved, pending });
        const result = await claim(actor, pending.day, pending.id);
        if (!isCurrent()) break; // Keep the receipt recoverable when this account returns.
        if (result.user_id !== actor || result.day !== pending.day) throw new Error("Check-in account or day changed.");
        const alreadyShown = read(actor).completedDay === pending.day;
        saved = { completedDay: result.status === "stale" ? saved.completedDay : pending.day };
        write(actor, saved);
        outcome.refresh = true; // Always re-read; a replay's balance may be old.
        outcome.notice ||= result.awarded && pending.day === today && !alreadyShown;
        if (pending.day === today) break;
      }
      retryAfter.delete(actor);
      return outcome;
    } catch (error) {
      retryAfter.set(actor, now() + 30_000);
      throw error;
    } finally { busy.delete(actor); }
  };
}
