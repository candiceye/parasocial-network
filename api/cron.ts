/* Called every 10 minutes by Supabase pg_cron + pg_net with a shared secret.
   Rolls groups into the new week, then sends due notifications. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { env, fail, rolloverAll, runNotifications } from "./_lib/server.js";
import { timingSafeEqual } from "node:crypto";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const got = Buffer.from(String(req.headers.authorization || ""));
  const want = Buffer.from(`Bearer ${env("CRON_SECRET")}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return fail(res, 401, "Nope");
  try {
    const rolled = await rolloverAll();
    const notes = await runNotifications();
    res.status(200).json({ ok: true, rolled, ...notes });
  } catch (e: any) {
    fail(res, 500, e?.message || "cron failed");
  }
}
