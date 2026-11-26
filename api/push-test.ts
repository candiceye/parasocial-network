/* Send a test notification to yourself (all your devices). */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { fail, onlyPost, pushTo, userFrom } from "./_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const user = await userFrom(req);
    if (!user) return fail(res, 401, "Sign in first.");
    const sent = await pushTo([user.id], { title: "Parasocial Network", body: "Notifications are on. You'll hear about your friends here.", tag: "test" });
    res.status(200).json({ ok: true, sent });
  } catch (e: any) {
    fail(res, 500, e?.message || "Could not send.");
  }
}
