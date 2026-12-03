/* A signed-in player permanently deletes their own account. The database cascades their
   profile, habits, logs, BUX, inventory and receipts. If they made their town, it passes to
   another resident (migration town_owner_handoff), so nobody else loses anything. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, fail, onlyPost, userFrom } from "./_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const user = await userFrom(req);
    if (!user) return fail(res, 401, "Sign in first.");
    const { confirm } = (req.body || {}) as { confirm?: string };
    if (String(confirm || "").trim().toLowerCase() !== "delete") return fail(res, 400, "Type delete to confirm.");
    // Hand any town they made to another resident first (town lock first, same order as the
    // Monday rollover), then delete the account. One retry covers a rare lock collision.
    for (let attempt = 0; attempt < 2; attempt++) {
      const handed = await db().rpc("pn_hand_on_account", { uid: user.id });
      const { error } = handed.error ? handed : await db().auth.admin.deleteUser(user.id);
      if (!error) return res.status(200).json({ ok: true });
      if (attempt === 1) return fail(res, 500, "Could not delete your account. Try again in a minute.");
    }
  } catch (e: any) {
    fail(res, 500, e?.message || "Could not delete your account.");
  }
}
