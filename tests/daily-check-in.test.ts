import { describe, expect, it, vi } from "vitest";
import { createDailyCheckIn, type CheckInResult } from "../src/lib/daily-check-in";

const today = "2026-11-26";
function fixture() {
  const saved = new Map<string, string>();
  const storage = { getItem: (k: string) => saved.get(k) || null, setItem: (k: string, v: string) => { saved.set(k, v); } };
  let n = 0, clock = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const claim = vi.fn(async (actor: string, day: string, _id: string): Promise<CheckInResult> =>
    ({ user_id: actor, day, awarded: true, status: "awarded", dollars: 1 }));
  const make = () => createDailyCheckIn({ storage, uuid, claim, now: () => clock });
  return { storage, saved, claim, make, advance: () => { clock += 30_001; } };
}

describe("daily check-in delivery", () => {
  it("first entry awards once, refresh/reload is quiet, next game day awards again", async () => {
    const f = fixture(), run = f.make();
    expect(await run("a", today, () => true)).toEqual({ notice: true, refresh: true });
    expect(await run("a", today, () => true)).toEqual({ notice: false, refresh: false });
    expect(await f.make()("a", today, () => true)).toEqual({ notice: false, refresh: false });
    expect(f.claim).toHaveBeenCalledTimes(1);
    expect((await run("a", "2026-11-27", () => true)).notice).toBe(true);
    expect(f.claim).toHaveBeenCalledTimes(2);
  });
  it("retains the exact request after a lost response, including through reload", async () => {
    const f = fixture(), run = f.make();
    f.claim.mockRejectedValueOnce(new Error("connection lost after commit"));
    await expect(run("a", today, () => true)).rejects.toThrow("connection lost");
    await run("a", today, () => true); // throttle repeated foreground events
    expect(f.claim).toHaveBeenCalledTimes(1);
    expect((await f.make()("a", today, () => true)).notice).toBe(true);
    expect(f.claim.mock.calls[1]).toEqual(f.claim.mock.calls[0]);
    expect((await f.make()("a", today, () => true)).notice).toBe(false);
  });
  it("retries an uncertain old day as that day, then makes a distinct current-day request", async () => {
    const f = fixture();
    f.claim.mockRejectedValueOnce(new Error("offline"));
    await expect(f.make()("a", "2026-11-25", () => true)).rejects.toThrow();
    f.claim.mockImplementationOnce(async (actor, day) => ({ user_id: actor, day, awarded: false, status: "stale" }));
    expect((await f.make()("a", today, () => true)).notice).toBe(true);
    expect(f.claim.mock.calls[1]).toEqual(f.claim.mock.calls[0]);
    expect(f.claim.mock.calls[2][1]).toBe(today);
    expect(f.claim.mock.calls[2][2]).not.toBe(f.claim.mock.calls[1][2]);
  });
  it("another tab's already-claimed response refreshes the balance without a notice", async () => {
    const f = fixture();
    f.claim.mockResolvedValueOnce({ user_id: "a", day: today, awarded: false, status: "already_claimed" });
    expect(await f.make()("a", today, () => true)).toEqual({ notice: false, refresh: true });
  });
  it("deduplicates overlapping loads and does not display a receipt after an account switch", async () => {
    const f = fixture(), run = f.make();
    let active = true;
    let resolve!: (r: CheckInResult) => void;
    f.claim.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    const pending = run("a", today, () => active);
    expect(await run("a", today, () => active)).toEqual({ notice: false, refresh: false });
    active = false;
    resolve({ user_id: "a", day: today, awarded: true, status: "awarded" });
    expect(await pending).toEqual({ notice: false, refresh: false });
    expect((await run("b", today, () => true)).notice).toBe(true);
    expect((await run("a", today, () => true)).notice).toBe(true);
    expect(f.claim.mock.calls[2]).toEqual(f.claim.mock.calls[0]);
  });
  it("never dispatches without a current authenticated account", async () => {
    const f = fixture();
    await f.make()("a", today, () => false);
    expect(f.claim).not.toHaveBeenCalled();
  });
  it("rejects mismatched receipt identities and retains the request", async () => {
    const f = fixture(), run = f.make();
    f.claim.mockResolvedValueOnce({ user_id: "b", day: today, awarded: true, status: "awarded" });
    await expect(run("a", today, () => true)).rejects.toThrow("account or day changed");
    f.advance();
    expect((await run("a", today, () => true)).notice).toBe(true);
    expect(f.claim.mock.calls[1]).toEqual(f.claim.mock.calls[0]);
  });
  it("uses memory when storage is blocked, so refresh stays quiet", async () => {
    const f = fixture();
    const run = createDailyCheckIn({ claim: f.claim, uuid: () => "00000000-0000-4000-8000-000000000001",
      storage: { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } });
    expect((await run("a", today, () => true)).notice).toBe(true);
    expect((await run("a", today, () => true)).notice).toBe(false);
    expect(f.claim).toHaveBeenCalledTimes(1);
  });
  it("reads a completion from another tab before repeating a recovered notification", async () => {
    const f = fixture();
    f.claim.mockImplementationOnce(async (actor, day) => {
      f.storage.setItem(`pn.daily-check-in.${actor}`, JSON.stringify({ completedDay: day }));
      return { user_id: actor, day, awarded: true, status: "awarded" };
    });
    expect(await f.make()("a", today, () => true)).toEqual({ notice: false, refresh: true });
  });
});
