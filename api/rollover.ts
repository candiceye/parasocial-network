/* A member opened the app after Monday 3am and the cron has not rolled their group yet. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, fail, onlyPost, startWeek, userFrom } from "./_lib/server.js";
import { gameDay, weekStart } from "../shared/time.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const user = await userFrom(req);
    if (!user) return fail(res, 401, "Sign in first.");
    const { data: me } = await db().from("profiles").select("group_id").eq("id", user.id).maybeSingle();
    if (!me?.group_id) return res.status(200).json({ ok: true });
    const { data: g } = await db().from("groups").select("id,current_week").eq("id", me.group_id).single();
    if (!g) return fail(res, 404, "Group not found.");
    const ws = weekStart(gameDay(new Date()));
    if (!g.current_week || g.current_week >= ws) return res.status(200).json({ ok: true, applied: false });
    const r = await startWeek(g.id, ws, ws);
    res.status(200).json({ ok: true, applied: r.applied });
  } catch (e: any) {
    fail(res, 500, e?.message || "Could not start the week.");
  }
}
