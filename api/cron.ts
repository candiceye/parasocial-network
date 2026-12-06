/* Called every 10 minutes by Supabase pg_cron + pg_net with a shared secret.
   Rolls groups into the new week, then sends due notifications. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { decideBoards, env, fail, rolloverAll, runNotifications } from "./_lib/server.js";
import { timingSafeEqual } from "node:crypto";

// A full town of 12 can mean dozens of pushes in one run (they are sent one by one).
export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const got = Buffer.from(String(req.headers.authorization || ""));
  const want = Buffer.from(`Bearer ${env("CRON_SECRET")}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return fail(res, 401, "Nope");
  try {
    const rolled = await rolloverAll();
    // A leaderboard problem must never hold up rollover or the other notifications.
    const boards = await decideBoards().catch((e: any) => { console.error(`leaderboard failed: ${e?.message || e}`); return 0; });
    const notes = await runNotifications();
    res.status(200).json({ ok: true, rolled, boards, ...notes });
  } catch (e: any) {
    fail(res, 500, e?.message || "cron failed");
  }
}
