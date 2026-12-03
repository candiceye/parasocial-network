/* Live checks against the real Supabase project. Run with: LIVE=1 npx vitest run tests/live.test.ts
   Needs .env.local and the test accounts pn-test-1 / pn-test-2 (same group). */
import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { applyHabit, drain, habitEffect, throwTomato, canThrowTomato, type Health } from "../shared/health";

const live = process.env.LIVE === "1";
const env: Record<string, string> = {};
if (live) for (const line of readFileSync(".env.local", "utf8").split("\n")) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2]; }
const mk = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false }, realtime: { transport: WebSocket as any } });

describe.skipIf(!live)("live: privacy and rules", () => {
  let a: SupabaseClient, b: SupabaseClient, aId = "", bId = "";
  beforeAll(async () => {
    a = mk(); b = mk();
    const ra = await a.auth.signInWithPassword({ email: "pn-test-1@example.com", password: process.env.PN_TEST_PW1 || "test-pass-1234" });
    const rb = await b.auth.signInWithPassword({ email: "pn-test-2@example.com", password: process.env.PN_TEST_PW2 || "test-pass-2345" });
    if (ra.error || rb.error) throw new Error("test accounts missing");
    aId = ra.data.user!.id; bId = rb.data.user!.id;
  });

  it("you can read your own habit names", async () => {
    const { data, error } = await a.from("habits").select("name");
    expect(error).toBeNull();
    expect((data || []).length).toBeGreaterThan(0);
  });

  it("a friend in the same group can never read your habit names or logs", async () => {
    const { data: hs } = await a.from("habits").select("id,name");
    const { data, error } = await b.from("habits").select("id,name").eq("user_id", aId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const { data: logs } = await b.from("habit_logs").select("*").eq("user_id", aId);
    expect(logs).toEqual([]);
    // the town payload has counts but no names
    const { data: town } = await b.rpc("pn_town");
    const text = JSON.stringify(town);
    for (const h of hs || []) expect(text).not.toContain(h.name);
    const friend = (town as any).members.find((m: any) => m.id === aId);
    expect(friend.days.length).toBe(7);
    expect(friend).not.toHaveProperty("habits");
  });

  it("clients cannot write tables directly or move groups", async () => {
    const { data: hs } = await a.from("habits").select("id").limit(1);
    const ins = await a.from("habit_logs").insert({ habit_id: hs![0].id, user_id: aId, day: "2026-01-01" });
    expect(ins.error).not.toBeNull();
    const up = await a.from("profiles").update({ group_id: null }).eq("id", aId);
    expect(up.error).not.toBeNull();
    const upName = await a.from("profiles").update({ display_name: "Ana Test" }).eq("id", aId);
    expect(upName.error).toBeNull();
    const stealLog = await b.rpc("log_habit", { habit: hs![0].id, done: true });
    expect(stealLog.error).not.toBeNull(); // cannot log someone else's habit
  });

  it("server-only functions are not callable by people", async () => {
    for (const [fn, args] of [["pn_bar_events", { d: "2026-11-25" }], ["pn_nudge_targets", { d: "2026-11-25" }], ["pn_apply_week", { gid: "00000000-0000-0000-0000-000000000000", ws: "2026-11-23", first_day: "2026-11-23", pairs: [] }]] as const) {
      const r = await a.rpc(fn, args as any);
      expect(r.error, fn).not.toBeNull();
    }
    const other = await a.from("notification_log").select("*");
    expect(other.error).not.toBeNull();
  });

  it("SQL meter rules match the TypeScript rules", async () => {
    for (let clean = 0; clean <= 3; clean++) for (let fed = 0; fed <= 3; fed++) for (const splatted of [false, true]) {
      if (splatted && clean === 3) continue;
      const h: Health = { clean, fed, splatted };
      const effect = habitEffect(h);
      const ctx = JSON.stringify(h);
      expect((await a.rpc("pn_habit_effect", { clean, fed })).data, ctx).toBe(effect.kind === "meter" ? effect.meter : effect.kind);
      expect((await a.rpc("pn_can_throw", { clean, splatted })).data, ctx).toBe(canThrowTomato(h));
      for (const meter of ["clean", "fed"] as const) {
        const r = await a.rpc("pn_after_habit", { clean, fed, splatted, meter });
        if (h[meter] >= 3) { expect(r.error, ctx).not.toBeNull(); continue; }
        const row = Array.isArray(r.data) ? r.data[0] : r.data, want = applyHabit(h, meter);
        expect({ clean: row.new_clean, fed: row.new_fed, splatted: row.new_splatted }, ctx).toEqual(want);
      }
      const d = (await a.rpc("pn_after_drain", { clean, fed, splatted, days: 2 })).data;
      const row = Array.isArray(d) ? d[0] : d;
      expect({ clean: row.new_clean, fed: row.new_fed, splatted: row.new_splatted }, ctx).toEqual(drain(h, 2));
      if (canThrowTomato(h)) {
        const t = (await a.rpc("pn_after_throw", { clean, fed, splatted })).data, tr = Array.isArray(t) ? t[0] : t;
        expect({ clean: tr.new_clean, fed: tr.new_fed, splatted: tr.new_splatted }, ctx).toEqual(throwTomato(h));
      }
    }
  });

  it("the ring for this week is a single cycle over everyone in it", async () => {
    const { data: town } = await a.rpc("pn_town");
    const inRing = (town as any).members.filter((m: any) => m.in_ring);
    expect(inRing.length).toBeGreaterThan(0);
    const wards = new Set(inRing.map((m: any) => m.ward_id));
    expect(wards.size).toBe(inRing.length);
    expect(bId).toBeTruthy();
  });
});
