/* Creator taps Start: the first (short) week begins today and runs until Sunday. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, fail, onlyPost, startWeek, userFrom } from "./_lib/server.js";
import { gameDay, weekStart } from "../shared/time.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const user = await userFrom(req);
    if (!user) return fail(res, 401, "Sign in first.");
    const { data: me } = await db().from("profiles").select("group_id").eq("id", user.id).maybeSingle();
    if (!me?.group_id) return fail(res, 400, "You're not in a group.");
    const { data: g } = await db().from("groups").select("id,creator_id,current_week").eq("id", me.group_id).single();
    if (!g) return fail(res, 404, "Group not found.");
    if (g.creator_id !== user.id) return fail(res, 403, "Only the person who made the group can start it.");
    if (g.current_week) return res.status(200).json({ ok: true, already: true });
    const today = gameDay(new Date());
    const r = await startWeek(g.id, weekStart(today), today);
    res.status(200).json({ ok: true, applied: r.applied });
  } catch (e: any) {
    fail(res, 500, e?.message || "Could not start.");
  }
}
