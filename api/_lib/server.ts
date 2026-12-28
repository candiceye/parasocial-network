/* Server helpers for Vercel functions. Uses the service role key (env only). */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as webpushNs from "web-push";
// web-push is CommonJS; this works in both the Vercel build and the Vite dev server.
const webpush: typeof import("web-push") = (webpushNs as any).default ?? webpushNs;
import type { VercelRequest, VercelResponse } from "@vercel/node";
import WebSocket from "ws";
import { gameDay, isoDow, wallClock, weekStart } from "../../shared/time.js";
import { makeRing, isSingleCycle, type Pair } from "../../shared/ring.js";
import type { MeterAlert } from "../../shared/health.js";
import { alertForCaretaker, alertForWard, nudgeText, revealText, REVIEW_TEXT, type Pronouns } from "../../shared/copy.js";

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

let admin: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (!admin) admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false }, realtime: { transport: WebSocket as any } });
  return admin;
}

export async function userFrom(req: VercelRequest): Promise<{ id: string; email?: string } | null> {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return null;
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? undefined };
}

export function fail(res: VercelResponse, status: number, message: string) {
  res.status(status).json({ error: message });
}

export function onlyPost(req: VercelRequest, res: VercelResponse): boolean {
  if (req.method !== "POST") { fail(res, 405, "Use POST"); return false; }
  return true;
}

/** Make and save the ring for one group's week. Safe to call twice (second call is a no-op). */
export async function startWeek(groupId: string, ws: string, firstDay: string): Promise<{ applied: boolean; pairs: Pair[] }> {
  const s = db();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: input, error } = await s.rpc("pn_ring_input", { gid: groupId, ws });
    if (error) throw error;
    const ids = (input.members as string[]) || [];
    const last = ((input.last as Pair[]) || []);
    // Every earlier week, so nobody keeps drawing the same ward while there are fresh ones.
    const { data: past, error: e1 } = await s.from("assignments").select("caretaker_id, ward_id").eq("group_id", groupId).lt("week_start", ws);
    if (e1) throw e1;
    const pairs = makeRing(ids, last, Math.random, 2000, (past ?? []).map(p => ({ caretaker: p.caretaker_id, ward: p.ward_id })));
    if (!isSingleCycle(ids, pairs)) throw new Error("Could not build one care cycle");
    const { data: applied, error: e2 } = await s.rpc("pn_apply_week", { gid: groupId, ws, first_day: firstDay, pairs });
    if (!e2) return { applied: !!applied, pairs };
    if (!String(e2.message).includes("does not match")) throw e2;
  }
  throw new Error("Could not build the ring");
}

/** Roll every started group into the current week if it is behind. */
export async function rolloverAll(now = new Date()) {
  const today = gameDay(now), ws = weekStart(today);
  const { data: groups, error } = await db().from("groups").select("id,current_week").not("current_week", "is", null).lt("current_week", ws);
  if (error) throw error;
  const out: string[] = [];
  for (const g of groups || []) {
    try { const r = await startWeek(g.id, ws, ws); if (r.applied) out.push(g.id); }
    catch (e: any) { console.error(`rollover failed for ${g.id}: ${e?.message || e}`); }   // retried next run
  }
  return out;
}

/** Save today's caretaker standing for every town that does not have one yet. Returns how many were saved. */
export async function decideBoards(): Promise<number> {
  const { data, error } = await db().rpc("pn_decide_standings");
  if (error) throw error;
  return (data as number) || 0;
}

/* ---------------- Web Push ---------------- */
let vapidReady = false;
function vapid() {
  if (!vapidReady) { webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY")); vapidReady = true; }
}

export interface PushMsg { title: string; body: string; url?: string; tag?: string }

export async function pushTo(userIds: string[], msg: PushMsg): Promise<number> {
  if (!userIds.length) return 0;
  vapid();
  const s = db();
  const { data: subs, error } = await s.from("push_subscriptions").select("endpoint,p256dh,auth,user_id").in("user_id", userIds);
  if (error) throw error;
  let sent = 0;
  await Promise.all((subs || []).map(async sub => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: msg.title, body: msg.body, url: msg.url || "/", tag: msg.tag }), { TTL: 60 * 60 * 12, urgency: "normal", timeout: 8000 });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await s.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    }
  }));
  return sent;
}

/** Claim a dedupe key. Returns true only the first time. */
async function claim(key: string): Promise<boolean> {
  const { data, error } = await db().from("notification_log").upsert({ key }, { onConflict: "key", ignoreDuplicates: true }).select("key");
  if (error) throw error;
  return (data || []).length > 0;
}

const TITLE = "Parasocial Network";

/** "Mira threw a tomato at you." for the person hit, "Mira threw a tomato at your ward Derek." for their caretaker. */
export function tomatoText(actor: string, wardHit?: string): string {
  return wardHit ? `${actor} threw a tomato at your ward ${wardHit}. Soap cleans it off.` : `${actor} threw a tomato at you. You lost 1 Clean.`;
}

/** "Mira sent locusts at the East block. You got hit. Derek got hit too." */
export function locustText(actor: string, block: string, youWereHit: boolean, wardHit?: string): string {
  const where = block === "east" ? "East block" : "West block";
  const parts = [`${actor} sent locusts at the ${where}.`];
  if (youWereHit) parts.push("You lost 2 Fed and 1 Clean.");
  if (wardHit) parts.push(youWereHit ? `Your ward ${wardHit} got hit too.` : `Your ward ${wardHit} got hit.`);
  return parts.join(" ");
}

/** Send whatever notifications are due right now. Every send is deduped by key. */
export async function runNotifications(now = new Date()) {
  const s = db();
  const today = gameDay(now), dow = isoDow(today), hour = wallClock(now).h;
  const log: string[] = [];
  const { data: profiles } = await s.from("profiles").select("id,display_name,pronouns,group_id,look");
  const byId = new Map((profiles || []).map(p => [p.id as string, p]));
  const { data: groups } = await s.from("groups").select("id,current_week").not("current_week", "is", null);
  const started = new Set((groups || []).map(g => g.id as string));
  // One account can live in several towns; memberships, not the selected town, decide who hears about a town.
  const { data: memberships } = await s.from("town_memberships").select("user_id,group_id");
  const membersOf = (gid: string) => (memberships || []).filter(m => m.group_id === gid).map(m => m.user_id as string);
  const livesInStartedTown = (id: string) => (memberships || []).some(m => m.user_id === id && started.has(m.group_id as string));

  // 1. Clean or Fed reached 1 or 0 at the 3am drain, delivered from 8am. Once per transition.
  if (hour >= 8 && hour < 23) {
    const { data: events, error } = await s.rpc("pn_meter_events", { d: today });
    if (error) throw error;
    for (const ev of events || []) {
      if (!started.has(ev.group_id)) continue;
      if (!(await claim(`meter:${ev.ward_id}:${today}:${ev.meter}`))) continue;
      const ward = byId.get(ev.ward_id); if (!ward) continue;
      const alert: MeterAlert = { meter: ev.meter, level: ev.level };
      const name = ward.display_name as string, pr = (ward.pronouns ?? null) as Pronouns;
      const self = ev.ward_id === ev.caretaker_id;
      const tag = `meter-${ev.ward_id}-${ev.meter}`;
      await pushTo([ev.caretaker_id], { title: TITLE, body: alertForCaretaker(alert, name, pr, self), tag });
      if (!self) await pushTo([ev.ward_id], { title: TITLE, body: alertForWard(alert), tag });
      // Only the ward and their caretaker hear about it. The rest of the town is not pinged.
      log.push(`${ev.meter} ${name} ${ev.level}`);
    }
  }

  // 2. Monday reveal, from 8am
  if (dow === 1 && hour >= 8 && hour < 23) {
    const { data: rows } = await s.from("assignments").select("caretaker_id,ward_id,group_id").eq("week_start", today);
    for (const a of rows || []) {
      if (!(await claim(`reveal:${a.caretaker_id}:${today}`))) continue;
      const ward = byId.get(a.ward_id);
      await pushTo([a.caretaker_id], { title: TITLE, body: revealText((ward?.display_name as string) || "a friend", a.caretaker_id === a.ward_id), tag: "reveal" });
      log.push(`reveal ${a.caretaker_id}`);
    }
  }

  // 3. Evening nudge, from 7pm, to anyone in the ring who has not logged today
  if (hour >= 19 && hour < 23) {
    const { data: targets, error } = await s.rpc("pn_nudge_targets", { d: today });
    if (error) throw error;
    for (const t of targets || []) {
      if (!(await claim(`nudge:${t.user_id}:${today}`))) continue;
      const ward = byId.get(t.ward_id);
      await pushTo([t.user_id], { title: TITLE, body: nudgeText((ward?.display_name as string) || "your friend", t.user_id === t.ward_id), tag: "nudge" });
      log.push(`nudge ${t.user_id}`);
    }
  }

  // 4. Sunday review reminder, from 6pm
  if (dow === 7 && hour >= 18 && hour < 23) {
    for (const p of profiles || []) {
      if (!livesInStartedTown(p.id as string) || !p.look) continue;
      if (!(await claim(`review:${p.id}:${today}`))) continue;
      await pushTo([p.id], { title: TITLE, body: REVIEW_TEXT, url: "/?review=1", tag: "review" });
      log.push(`review ${p.id}`);
    }
  }
  // 5. A locust swarm hit a town today. Everyone in that town hears once, within about ten minutes.
  if (hour >= 8 && hour < 23) {
    const { data: swarms, error } = await s.from("locust_swarms").select("group_id,block,actor_id,victims").eq("day", today);
    if (error) throw error;
    for (const swarm of swarms || []) {
      if (!started.has(swarm.group_id) || !(await claim(`locust:${swarm.group_id}:${today}`))) continue;
      const week = (groups || []).find(g => g.id === swarm.group_id)?.current_week;
      const { data: rings } = await s.from("assignments").select("caretaker_id,ward_id").eq("group_id", swarm.group_id).eq("week_start", week);
      const hit = new Set(((swarm.victims || []) as { id: string }[]).map(v => v.id));
      const actor = (byId.get(swarm.actor_id)?.display_name as string) || "Someone";
      await Promise.all(membersOf(swarm.group_id).filter(id => id !== swarm.actor_id).map(id => {
        const wardId = (rings || []).find(r => r.caretaker_id === id)?.ward_id as string | undefined;
        const wardName = wardId && wardId !== id && hit.has(wardId) ? (byId.get(wardId)?.display_name as string | undefined) : undefined;
        return pushTo([id], { title: TITLE, body: locustText(actor, swarm.block, hit.has(id), wardName), tag: "locusts" });
      }));
      log.push(`locusts ${swarm.group_id}`);
    }
  }
  // 6. A tomato was thrown. The person hit and their caretaker hear once, within about ten minutes.
  if (hour >= 8 && hour < 23) {
    const since = new Date(now.getTime() - 12 * 3600 * 1000).toISOString();
    const { data: throws, error } = await s.from("town_history").select("id,group_id,source_id,source_key,actor_name")
      .eq("kind", "tomato").gte("occurred_at", since);
    if (error) throw error;
    for (const t of throws || []) {
      if (!started.has(t.group_id) || !(await claim(`tomato:${t.id}`))) continue;
      const { data: receipt } = await s.from("tomato_receipts").select("target_id").eq("actor_id", t.source_id).eq("request_id", t.source_key).maybeSingle();
      const targetId = receipt?.target_id as string | undefined;
      if (!targetId) continue;
      const week = (groups || []).find(g => g.id === t.group_id)?.current_week;
      const { data: ring } = await s.from("assignments").select("caretaker_id").eq("group_id", t.group_id).eq("week_start", week).eq("ward_id", targetId).maybeSingle();
      const caretakerId = ring?.caretaker_id as string | undefined;
      const actor = (t.actor_name as string) || "Someone", tag = `tomato-${t.id}`;
      if (targetId !== t.source_id) await pushTo([targetId], { title: TITLE, body: tomatoText(actor), tag });
      if (caretakerId && caretakerId !== targetId && caretakerId !== t.source_id) {
        await pushTo([caretakerId], { title: TITLE, body: tomatoText(actor, (byId.get(targetId)?.display_name as string) || "your ward"), tag });
      }
      log.push(`tomato ${t.id}`);
    }
  }
  return { today, hour, sent: log };
}
