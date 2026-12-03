/* Account creation stays on the server because public Supabase sign up is off.
   People choose a town after they have signed in. */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, fail, onlyPost } from "./_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyPost(req, res)) return;
  try {
    const { email, password } = (req.body || {}) as Record<string, string | undefined>;
    const mail = String(email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return fail(res, 400, "That email doesn't look right.");
    if (!password || password.length < 8) return fail(res, 400, "Use a password with at least 8 characters.");
    const s = db();
    const { error } = await s.auth.admin.createUser({
      email: mail, password, email_confirm: true,
      user_metadata: {},
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return fail(res, 400, "There's already an account with that email. Try signing in.");
      return fail(res, 400, error.message);
    }
    res.status(200).json({ ok: true });
  } catch (e: any) {
    fail(res, 500, e?.message || "Something went wrong.");
  }
}
